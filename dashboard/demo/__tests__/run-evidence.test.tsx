import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { finishedAttempts, summarizeAttempts, taskRecord } from '../data/metrics'
import { DemoSidebar } from '../components/DemoSidebar'
import { GENERIC_COMMANDS, TRAJECTORY_COMMANDS } from '../data/sprint-timeline'
import { useSimulation } from '../hooks/useSimulation'
import { DemoMissionControl } from '../views/DemoMissionControl'
import { DemoObservability } from '../views/DemoObservability'
import { DemoTrajectories } from '../views/DemoTrajectories'
import { readSource } from './source'

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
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
    expect(owner, `${c.taskId} at ${c.timestamp}s`).toBeDefined()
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
  expect(screen.getAllByText('rc=0')).toHaveLength(3)
  expect(screen.getAllByText('failed')).toHaveLength(1)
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
  expect(screen.getByText(/The dashboard task failed on its first try, and a stronger agent fixed it/)).toBeInTheDocument()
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

const openTrajectory = (seconds: number, name: RegExp) => {
  const { state } = runTo(seconds).current
  const view = render(<DemoTrajectories state={state} />)
  fireEvent.click(screen.getByRole('button', { name }))
  return view
}

it('marks shell commands as commands and gives edits, escalations and memory their own label', () => {
  const rows = [...TRAJECTORY_COMMANDS, ...GENERIC_COMMANDS]
  for (const { tool, command } of rows) {
    expect(/^(cat|mkdir|ls|npm) /.test(command), command).toBe(tool === 'bash')
    expect(command).not.toMatch(/^write |^\[|\((orchestrator|with)/)
  }

  openTrajectory(60, /create_dashboard_visualization/)
  const labels = (text: string) => screen.queryAllByText(text, { selector: 'span' }).length
  expect([labels('bash'), labels('edit'), labels('escalation')]).toEqual([3, 2, 1])
  expect(screen.getByText(/^mini-swe-agent-1 → orchestrator-planner: /)).toBeInTheDocument()
  expect(screen.queryByText('rc=1')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: /add_export_functionality/ }))
  expect([labels('bash'), labels('edit'), labels('memory')]).toEqual([1, 1, 1])
})

it('says which part of the steps the replay shows', () => {
  openTrajectory(60, /create_dashboard_visualization/)
  expect(screen.getByText('Step replay: 6 of 24 steps, a selection')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /add_export_functionality/ }))
  expect(screen.getByText('Step replay: 3 of 16 steps, a selection')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /design_database_schema/ }))
  expect(screen.getByText('Step replay: a generic sample, not the 12 steps of this task')).toBeInTheDocument()
})

it('shows no number in Trajectories that Mission Control contradicts, in any second of the run', () => {
  const { result } = renderHook(() => useSimulation({ planPause: false }))
  const missionView = () => (
    <DemoMissionControl state={result.current.state} onNavigate={noop} onNewRun={noop} onApprovePlan={noop} onReadPlan={noop} />
  )
  const mission = render(missionView())
  const replay = render(<DemoTrajectories state={result.current.state} />)
  const commands = new Set([...TRAJECTORY_COMMANDS, ...GENERIC_COMMANDS].map(c => c.command))

  const missionStep = new Map<string, string>() // '31.0s' -> '9/24', as Mission Control shows it
  const linesSeen = new Set<string>()
  const contradictions = new Set<string>()

  while (result.current.state.phase !== 'complete') {
    advance(0.1)
    const { elapsed, tasks } = result.current.state
    mission.rerender(missionView())
    const step = within(mission.container).queryByText('Step')?.querySelector('span')?.textContent
    if (step) missionStep.set(`${elapsed.toFixed(1)}s`, step)

    if (!Number.isInteger(elapsed)) continue
    replay.rerender(<DemoTrajectories state={result.current.state} />)
    const files = replay.container.querySelectorAll('.demo-trajectory-list button')
    tasks.filter(t => t.status === 'done').forEach((task, i) => {
      fireEvent.click(files[i])
      const label = within(replay.container).getByText(/^Step replay: /)
      const total = label.textContent!.match(/(\d+) steps/)![1]
      if (Number(total) !== task.stepsDone) contradictions.add(`${task.id} has ${total} steps, Mission Control ${task.stepsDone}`)

      // Beside its command, a line may show a time, an exit code, or the step Mission Control showed then
      for (const line of [...label.parentElement!.children].slice(1)) {
        const texts = [...line.firstElementChild!.querySelectorAll('span:not(:has(span))')].map(el => el.textContent!)
        const facts = texts.filter(t => !commands.has(t)).join(' ')
        const time = facts.match(/\d+\.\ds/)?.[0] ?? 'no time'
        const shown = missionStep.get(time)
        linesSeen.add(`${task.id} ${time} ${shown?.split('/')[1]}`)
        for (const [number] of facts.replace(/\d+\.\ds|rc=\d+/g, '').matchAll(/\d+/g)) {
          if (number !== shown?.split('/')[0]) contradictions.add(`${task.id} at ${time}: line ${number}, Mission Control ${shown}`)
        }
      }
    })
  }

  // Every scripted line was compared with a real Mission Control figure for the same task
  for (const { taskId, timestamp } of TRAJECTORY_COMMANDS) {
    const { steps } = result.current.state.tasks.find(t => t.id === taskId)!
    expect(linesSeen).toContain(`${taskId} ${timestamp.toFixed(1)}s ${steps}`)
  }
  expect([...contradictions]).toEqual([])
})

it('names the app version and the tool version, one number each', () => {
  const sidebar = render(<DemoSidebar activeView="trajectory" onNavigate={noop} />)
  const released = readSource('../justai/__init__.py').match(/__version__ = "(.+)"/)![1]
  expect(screen.getAllByText(/\bv\d/).map(el => el.textContent)).toEqual([`App v${released}`])
  sidebar.unmount()

  openTrajectory(60, /create_dashboard_visualization/)
  for (const mode of ['Post-Mortem', 'Audit']) {
    fireEvent.click(screen.getByRole('button', { name: mode }))
    expect(screen.getByText('Tool version')).toBeInTheDocument()
    expect(screen.getByText('mini-swe-agent v2.2.8')).toBeInTheDocument()
    expect(screen.queryByText('Version')).toBeNull()
  }
})
