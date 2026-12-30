import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { finishedAttempts, summarizeAttempts, taskRecord } from '../data/metrics'
import { SAMPLE_TASK_COSTS, TRAJECTORY_COMMANDS } from '../data/sprint-timeline'
import { useSimulation } from '../hooks/useSimulation'
import { DemoMissionControl } from '../views/DemoMissionControl'
import { DemoObservability } from '../views/DemoObservability'
import { DemoTrajectories } from '../views/DemoTrajectories'

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const advance = (seconds: number) => act(() => { vi.advanceTimersByTime(seconds * 1000) })

function runTo(seconds: number) {
  const { result } = renderHook(() => useSimulation({ planPause: false }))
  advance(seconds)
  return result
}

const noop = () => {}

it('ends with one coherent set of run totals', () => {
  const { state } = runTo(60).current
  const summary = summarizeAttempts(state.attempts)

  expect(state.phase).toBe('complete')
  expect(state.elapsed).toBe(60)
  expect(state.completedCount).toBe(8)
  expect(summary).toMatchObject({ finished: 9, succeeded: 8, failed: 1, recovered: 1 })
  expect(state.totalCost).toBeCloseTo(2.2)
  expect(summary.failedCost).toBeCloseTo(0.06)
  expect(state.tasks.reduce((sum, t) => sum + t.cost, 0)).toBeCloseTo(state.totalCost)
  for (const task of state.tasks) expect(SAMPLE_TASK_COSTS.get(task.id)).toBeCloseTo(task.cost)
  expect(state.successRate).toBeCloseTo(800 / 9)

  expect(state.events[state.events.length - 1].detail).toBe(
    'Sprint complete: 8/8 tasks done, 8/9 attempts succeeded, 1 failed attempt recovered, $2.20 sample run cost',
  )
  for (const a of finishedAttempts(state.attempts)) {
    const logged = state.events.some(
      e => e.time === a.endedAt && e.detail.includes(`$${a.cost.toFixed(2)}`),
    )
    expect(logged, `${a.taskId} attempt ${a.attempt}`).toBe(true)
  }
})

it('keeps the failed attempt on record through escalation and recovery', () => {
  const result = runTo(23.5)
  const during = result.current.state
  const failed = during.attempts.find(a => a.outcome === 'failed')

  expect(during.tasks.find(t => t.id === 'task-4')?.status).toBe('pending')
  expect(failed).toMatchObject({ taskId: 'task-4', attempt: 1, startedAt: 17, endedAt: 22, cost: 0.06 })
  expect(summarizeAttempts(during.attempts)).toMatchObject({ finished: 4, failed: 1, recovered: 0 })
  expect(during.totalCost).toBeCloseTo(0.88)
  expect(during.successRate).toBeCloseTo(75)

  advance(36.5)
  const { state } = result.current
  expect(state.attempts.find(a => a.outcome === 'failed')).toEqual(failed)
  expect(state.tasks.find(t => t.id === 'task-4')?.status).toBe('done')
})

it('stops at the scripted finish when a speed change puts ticks between event times', () => {
  const { result } = renderHook(() => useSimulation({ planPause: false }))
  act(() => result.current.controls.setSpeed(0.5))
  advance(0.1)
  expect(result.current.state.elapsed).toBe(0.05)
  act(() => result.current.controls.setSpeed(2))
  advance(30)
  expect(result.current.state).toMatchObject({ phase: 'complete', elapsed: 60, completedCount: 8 })
})

it('records commands inside their attempt, with a nonzero exit for the error', () => {
  const { attempts } = runTo(60).current.state
  for (const c of TRAJECTORY_COMMANDS) {
    const owner = attempts.find(
      a => a.taskId === c.taskId && a.startedAt <= c.timestamp && c.timestamp <= (a.endedAt ?? -1),
    )
    expect(owner, `${c.taskId} step ${c.step}`).toBeDefined()
    expect(c.returnCode !== 0).toBe(c.output.startsWith('ERROR'))
  }
})

it('shows stable evidence times, true exit codes and one task 4 duration', () => {
  const result = runTo(33)
  const record = taskRecord(result.current.state.attempts, 'task-4')
  expect(record).toMatchObject({ startedAt: 17, endedAt: 32, duration: 15, retryGap: 2.5 })

  const view = render(<DemoTrajectories state={result.current.state} />)
  expect(screen.getByText(/finished at 32\.0s/)).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: /create_dashboard_visualization/ }))
  expect(screen.getAllByText('rc=1')).toHaveLength(1)
  expect(screen.getAllByText('rc=0')).toHaveLength(5)
  expect(screen.getByText('15.0s')).toBeInTheDocument()

  advance(27)
  view.rerender(<DemoTrajectories state={result.current.state} />)
  expect(screen.getByText(/finished at 32\.0s/)).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Audit' }))
  expect(screen.getByText('15.0s')).toBeInTheDocument()
  expect(screen.getByText(/escalated from mini-swe-agent-1 to orchestrator-planner/)).toBeInTheDocument()
  expect(screen.getByText('failed · 5.0s · $0.06 · worker-standard')).toBeInTheDocument()
  expect(screen.getByText('succeeded · 7.5s · $0.58 · orchestrator-large')).toBeInTheDocument()
})

it('explains the finished sample and offers a replay', () => {
  const { state } = runTo(60).current
  const replay = vi.fn()
  render(<DemoMissionControl state={state} onNavigate={noop} onNewRun={replay} onApprovePlan={noop} onReadPlan={noop} />)
  expect(screen.getByText(/8 of 8 sample tasks finished/)).toBeInTheDocument()
  expect(screen.getByText(/1 failed attempt was recovered/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Run it again' }))
  expect(replay).toHaveBeenCalledOnce()
})

it('stores the routing lesson only after the failure and marks the 40% claim', () => {
  const result = runTo(22.5)
  const keys = () => result.current.state.memories.map(m => m.key)
  expect(keys()).not.toContain('model:routing-preference')
  advance(2.5)
  expect(keys()).toContain('model:routing-preference')

  const claims = result.current.state.memories.filter(m => m.value.includes('40%'))
  expect(claims).toHaveLength(1)
  expect(claims[0].value).toMatch(/illustrative/i)
})

it('shows no quality figure before an attempt has finished', () => {
  const { state } = runTo(5).current
  render(<DemoObservability state={state} />)
  expect(screen.getByText('No quality data yet')).toBeInTheDocument()
  expect(screen.getByText('No latency data yet')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '30d' })).toBeNull()
})

it('uses attempt data for the final quality figure', () => {
  const { state } = runTo(60).current
  render(<DemoObservability state={state} />)
  expect(screen.getByText('$2.20')).toBeInTheDocument()
  expect(screen.getByText('89%')).toBeInTheDocument()
  expect(screen.getByText('8 succeeded / 1 failed')).toBeInTheDocument()
})

it('names gaps by what is happening and has no time range control', () => {
  const result = runTo(32.5)
  const view = render(
    <DemoMissionControl state={result.current.state} onNavigate={noop} onNewRun={noop} onApprovePlan={noop} onReadPlan={noop} />,
  )
  expect(screen.getByText('Between tasks')).toBeInTheDocument()
  expect(screen.getByText('Sample Run Cost')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '24h' })).toBeNull()
  expect(screen.queryByText(/\/run/)).toBeNull()

  advance(24.5)
  view.rerender(<DemoMissionControl state={result.current.state} onNavigate={noop} onNewRun={noop} onApprovePlan={noop} onReadPlan={noop} />)
  expect(screen.getByText('Sample run · Reviewing results')).toBeInTheDocument()
})

it('shows claimed work and the end of synthesis before the run completes', () => {
  const result = runTo(8.5)
  const view = render(<DemoMissionControl state={result.current.state} onNavigate={noop} onNewRun={noop} onApprovePlan={noop} onReadPlan={noop} />)
  expect(screen.getByText('Starting claimed tasks')).toBeInTheDocument()
  expect(screen.getByText('2 active now')).toBeInTheDocument()
  expect(screen.queryByText('Between tasks')).toBeNull()

  advance(49.5)
  view.rerender(<DemoMissionControl state={result.current.state} onNavigate={noop} onNewRun={noop} onApprovePlan={noop} onReadPlan={noop} />)
  expect(screen.getByText('Sample run · Synthesizing results')).toBeInTheDocument()
  advance(1)
  view.rerender(<DemoMissionControl state={result.current.state} onNavigate={noop} onNewRun={noop} onApprovePlan={noop} onReadPlan={noop} />)
  expect(screen.getByText('Sample run · Synthesis complete')).toBeInTheDocument()
  expect(screen.queryByText('Synthesizing results')).toBeNull()
})
