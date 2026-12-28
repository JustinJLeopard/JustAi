import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { SimulationState } from '../data/types'
import { useSimulation } from '../hooks/useSimulation'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

function expectFirstWork(state: SimulationState) {
  const task = state.tasks.find(t => t.id === 'task-1')!
  expect(task.status).toBe('in_progress')
  expect(Math.floor(task.stepsDone)).toBeGreaterThanOrEqual(1)
  expect(state.agents.find(a => a.currentTaskId === 'task-1')?.status).toBe('active')
  expect(state.phase).toBe('executing')
  expect(state.events.some(e => e.type === 'task')).toBe(true)
}

it('shows real work within 2s on load and replay, with honest pause and speed', () => {
  const { result } = renderHook(() => useSimulation())
  expect(result.current.state.speed).toBe(1)
  advance(1900)
  expectFirstWork(result.current.state)

  act(() => result.current.controls.pause())
  const paused = result.current.state
  advance(3000)
  expect(result.current.state).toEqual(paused)

  act(() => {
    result.current.controls.setSpeed(2)
    result.current.controls.play()
  })
  advance(500)
  expect(result.current.state.elapsed).toBeCloseTo(paused.elapsed + 1)

  act(() => result.current.controls.replay())
  expect(result.current.state).toMatchObject({
    elapsed: 0, speed: 1, paused: false, events: [], completedCount: 0,
  })
  expect(result.current.state.tasks.every(t => t.status === 'pending')).toBe(true)
  advance(1900)
  expectFirstWork(result.current.state)
})
