import { act, render, renderHook, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { SprintBar } from '../components/SprintBar'
import { PLAN_PAUSE_MS } from '../hooks/previewPause'
import { useSimulation } from '../hooks/useSimulation'
import { previewPauseEnabled } from '../previewFlag'
import { DemoRunHistory } from '../views/DemoRunHistory'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
const noop = () => {}

it('is on for previews or a local opt-in, and never in production', () => {
  expect(previewPauseEnabled({})).toBe(false)
  expect(previewPauseEnabled({ VERCEL_ENV: 'preview' })).toBe(true)
  expect(previewPauseEnabled({ JUSTAI_PLAN_PAUSE: '1' })).toBe(true)
  expect(previewPauseEnabled({ VERCEL_ENV: 'production' })).toBe(false)
  expect(previewPauseEnabled({ VERCEL_ENV: 'production', JUSTAI_PLAN_PAUSE: '1' })).toBe(false)
})

it('leaves the normal script alone by default', () => {
  const { result } = renderHook(() => useSimulation())
  advance(700)
  expect(result.current.state).toMatchObject({
    elapsed: 0.7, phase: 'executing', planPause: { status: 'off' },
  })
})

it('holds scripted time at the planning boundary, then resumes by itself', () => {
  const { result } = renderHook(() => useSimulation({ planPause: true }))
  advance(600)
  expect(result.current.state).toMatchObject({
    elapsed: 0.6, phase: 'planning', planPause: { status: 'waiting' },
    pipeline: { plan: 'done', execute: 'idle' },
    attempts: [],
  })

  render(
    <SprintBar state={result.current.state} onPlay={noop} onPause={noop} onSetSpeed={noop} onReplay={noop} />,
  )
  expect(screen.getByRole('status')).toHaveTextContent('Waiting for your yes')
  render(<DemoRunHistory state={result.current.state} />)
  const log = within(screen.getByRole('region', { name: 'Event Log' }))
  expect(log.getByText(/^Plan ready: 8 tasks/)).toBeInTheDocument()
  expect(log.getByText(/^Waiting for your yes/)).toBeInTheDocument()

  advance(PLAN_PAUSE_MS - 100)
  expect(result.current.state).toMatchObject({ elapsed: 0.6, planPause: { status: 'waiting' } })
  advance(200)
  expect(result.current.state).toMatchObject({
    elapsed: 0.7, phase: 'executing', planPause: { status: 'done' },
  })
})

it('keeps pause, speed and replay coherent during the hold', () => {
  const { result } = renderHook(() => useSimulation({ planPause: true }))
  act(() => result.current.controls.setSpeed(2))
  advance(300)
  expect(result.current.state).toMatchObject({ elapsed: 0.6, planPause: { status: 'waiting' } })

  // The user's own pause freezes the countdown
  act(() => result.current.controls.pause())
  const paused = result.current.state
  advance(10_000)
  expect(result.current.state).toEqual(paused)

  // Playing resumes it; the hold is real time even at 2x
  act(() => result.current.controls.play())
  advance(PLAN_PAUSE_MS - 100)
  expect(result.current.state.planPause.status).toBe('waiting')
  advance(200)
  expect(result.current.state).toMatchObject({ elapsed: 0.8, planPause: { status: 'done' } })

  act(() => result.current.controls.replay())
  expect(result.current.state).toMatchObject({
    elapsed: 0, speed: 1, events: [], attempts: [], planPause: { status: 'armed' },
  })
  advance(600)
  expect(result.current.state.planPause.status).toBe('waiting')
  expect(result.current.state.events.filter(e => e.detail.startsWith('Waiting for your yes'))).toHaveLength(1)
})

it('uses real elapsed time when browser callbacks arrive late', () => {
  const now = vi.spyOn(performance, 'now').mockReturnValue(600)
  const { result } = renderHook(() => useSimulation({ planPause: true }))
  advance(600)
  expect(result.current.state.planPause.status).toBe('waiting')

  now.mockReturnValue(3600)
  advance(100)
  expect(result.current.state.planPause.status).toBe('done')
  advance(100)
  expect(result.current.state).toMatchObject({ phase: 'executing', elapsed: 0.7 })
})
