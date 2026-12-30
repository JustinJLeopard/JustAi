import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { PLAN_PAUSE_MS } from '../hooks/previewPause'
import { useSimulation } from '../hooks/useSimulation'
import { planPauseEnabled } from '../planPauseFlag'
import { DemoMissionControl } from '../views/DemoMissionControl'
import { DemoRunHistory } from '../views/DemoRunHistory'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
const noop = () => {}

it('gives the visitor about two seconds before asking and starts no work in that time', () => {
  const { result } = renderHook(() => useSimulation({ planPause: true }))
  advance(1900)
  expect(result.current.state.planPause.status).not.toBe('waiting')
  expect(result.current.state.attempts).toHaveLength(0)
  advance(100)
  expect(result.current.state.planPause.status).toBe('waiting')
})

it('shows a folded sample plan and accepts the visitor’s yes', () => {
  function Mission() {
    const { state, controls } = useSimulation({ planPause: true })
    return <DemoMissionControl state={state} onNavigate={noop} onNewRun={controls.replay}
      onApprovePlan={controls.approvePlan} onReadPlan={controls.readPlan} />
  }
  render(<Mission />)
  advance(2000)
  const plan = screen.getByText('Show the plan', { selector: 'summary' })
  expect(plan.parentElement).not.toHaveAttribute('open')
  fireEvent.click(plan)
  fireEvent(plan.parentElement!, new Event('toggle'))
  expect(plan.parentElement).toHaveAttribute('open')
  expect(plan).toHaveTextContent('Hide the plan')
  expect(within(plan.parentElement!).getAllByRole('listitem')).toHaveLength(8)
  expect(within(plan.parentElement!).getByText('Sample total $2.20')).toBeInTheDocument()
  expect(within(plan.parentElement!).getByText('$0.64')).toBeInTheDocument()
  advance(PLAN_PAUSE_MS + 500)
  expect(plan.parentElement).toHaveAttribute('open')
  expect(screen.getByText('Countdown paused while the plan is open.')).toBeInTheDocument()
  const yes = screen.getByRole('button', { name: 'Yes, go' })
  fireEvent.click(yes)
  expect(screen.getByText('You said yes.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Yes, go' })).not.toBeInTheDocument()
})

it('records one visitor response and one first-task attempt after duplicate calls', () => {
  const { result } = renderHook(() => useSimulation({ planPause: true }))
  advance(2000)
  act(() => {
    result.current.controls.approvePlan()
    result.current.controls.approvePlan()
  })
  advance(1900)
  expect(result.current.state.events.filter(e => e.detail.startsWith('You said yes.'))).toHaveLength(1)
  expect(result.current.state.attempts.filter(a => a.taskId === 'task-1')).toHaveLength(1)
})

it('records a timeout as demo continuation, with no approval', () => {
  const { result } = renderHook(() => useSimulation({ planPause: true }))
  advance(2000 + PLAN_PAUSE_MS)
  expect(result.current.state.planPause).toMatchObject({ status: 'done', response: 'timeout' })
  const actions = result.current.state.events.map(e => e.detail)
  expect(actions.filter(line => line.includes(
    'Nobody clicked, so the demo goes on. In a real run, steps that need your approval wait for your yes.',
  ))).toHaveLength(1)
  expect(actions.some(line => line.startsWith('You said yes.'))).toBe(false)
})

it('is on for Vercel deployments or a local opt-in', () => {
  expect(planPauseEnabled({})).toBe(false)
  expect(planPauseEnabled({ VERCEL_ENV: 'preview' })).toBe(true)
  expect(planPauseEnabled({ JUSTAI_PLAN_PAUSE: '1' })).toBe(true)
  expect(planPauseEnabled({ VERCEL_ENV: 'production' })).toBe(true)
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
  advance(2000)
  expect(result.current.state).toMatchObject({
    elapsed: 0.6, phase: 'planning', planPause: { status: 'waiting' },
    pipeline: { plan: 'done', execute: 'idle' },
    attempts: [],
  })

  render(
    <DemoMissionControl state={result.current.state} onNavigate={noop}
      onNewRun={noop} onApprovePlan={noop} onReadPlan={noop} />,
  )
  expect(screen.getByRole('status')).toHaveTextContent('Waiting for your yes')
  render(<DemoRunHistory state={result.current.state} />)
  const log = within(screen.getByRole('region', { name: 'Event Log' }))
  expect(log.getByText(/^Plan ready: 8 tasks/)).toBeInTheDocument()
  expect(log.getByText('Waiting for your yes: plan ready. The demo goes on by itself.')).toBeInTheDocument()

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
  advance(1700)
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
  advance(2000)
  expect(result.current.state.planPause.status).toBe('waiting')
  expect(result.current.state.events.filter(e => e.detail.startsWith('Waiting for your yes'))).toHaveLength(1)
})

it('uses real elapsed time when browser callbacks arrive late', () => {
  const { result } = renderHook(() => useSimulation({ planPause: true }))
  advance(2000)
  expect(result.current.state.planPause.status).toBe('waiting')

  vi.spyOn(performance, 'now').mockReturnValue(2000 + PLAN_PAUSE_MS)
  advance(100)
  expect(result.current.state.planPause.status).toBe('done')
  advance(100)
  expect(result.current.state).toMatchObject({ phase: 'executing', elapsed: 0.7 })
})

it('records a late click as a timeout even before the next browser tick', () => {
  const { result } = renderHook(() => useSimulation({ planPause: true }))
  advance(2000)
  vi.spyOn(performance, 'now').mockReturnValue(2000 + PLAN_PAUSE_MS)
  act(() => {
    result.current.controls.approvePlan()
    result.current.controls.approvePlan()
  })
  expect(result.current.state.planPause).toEqual({ status: 'done', response: 'timeout' })
  expect(result.current.state.events.filter(e => e.detail.startsWith('Nobody clicked'))).toHaveLength(1)
})

it('resumes only when both the plan and playback stop holding the countdown', () => {
  const { result } = renderHook(() => useSimulation({ planPause: true }))
  advance(4000)
  act(() => result.current.controls.readPlan(true))
  advance(10_000)
  expect(result.current.state.planPause).toMatchObject({ status: 'waiting', remainingMs: 4000 })

  act(() => result.current.controls.pause())
  act(() => result.current.controls.readPlan(false))
  advance(10_000)
  expect(result.current.state.attempts).toHaveLength(0)
  act(() => result.current.controls.play())
  advance(3900)
  expect(result.current.state.planPause.status).toBe('waiting')
  advance(100)
  expect(result.current.state.planPause).toEqual({ status: 'done', response: 'timeout' })
  const { events } = result.current.state
  expect(events[events.length - 1]?.detail).toContain('Waited 26.0 s.')
})
