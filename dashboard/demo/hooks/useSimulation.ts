/**
 * JustAi Demo — Simulation Engine
 *
 * React hook that drives a deterministic state machine for the interactive demo.
 * Processes TIMELINE events on a 100ms interval, supports play/pause/speed/reset,
 * and computes derived metrics (cost, latency, success rate).
 *
 * The simulation is fully self-contained — no network calls, no side effects
 * beyond React state. All data comes from sprint-timeline.ts.
 */

import { useCallback, useEffect, useRef, useState } from 'react' // useRef still needed for intervalRef

import type {
  DemoTask,
  DemoAgent,
  DemoAttempt,
  DemoEvent,
  DemoMemoryEntry,
  ControlPlaneState,
  SimPhase,
  SimulationState,
  SpeedMultiplier,
  TimelineAction,
} from '../data/types'

import {
  INITIAL_TASKS,
  INITIAL_AGENTS,
  INITIAL_MEMORIES,
  TIMELINE,
} from '../data/sprint-timeline'
import { completedTaskRecords, runSummaryText, summarizeAttempts, taskCost } from '../data/metrics'
import {
  finishPlanPause, PLAN_PAUSE_ENABLED, setPlanReading, setPlaybackPaused, startPlanPause, stepPlanPause,
} from './previewPause'

// ── Constants ────────────────────────────────────────────────────────────────

const TICK_INTERVAL_MS = 100 // 100ms real-time tick
const SECONDS_PER_TICK = 0.1 // base: each tick = 0.1 simulated seconds
const SCRIPT_END = TIMELINE[TIMELINE.length - 1].time

// ── Helper: deep-clone arrays of plain objects ───────────────────────────────

function cloneTasks(tasks: DemoTask[]): DemoTask[] {
  return tasks.map(t => ({ ...t }))
}

function cloneAgents(agents: DemoAgent[]): DemoAgent[] {
  return agents.map(a => ({ ...a }))
}

// ── Initial control-plane state ──────────────────────────────────────────────

function initialPipeline(): ControlPlaneState {
  return {
    intent: 'idle',
    plan: 'idle',
    execute: 'idle',
    review: 'idle',
    synthesize: 'idle',
  }
}

// ── Initial simulation state ─────────────────────────────────────────────────

function initialState(planPause: boolean): SimulationState {
  // Auto-play on mount: marketing visitors land directly on a running sprint,
  // not on a frozen "click ▶ to begin" screen. Pause control still available
  // in SprintBar. Reset/replay paths use this same initial state.
  return {
    phase: 'planning',
    elapsed: 0,
    speed: 1,
    paused: false,
    tasks: cloneTasks(INITIAL_TASKS),
    agents: cloneAgents(INITIAL_AGENTS),
    pipeline: initialPipeline(),
    memories: [],
    events: [],
    attempts: [],
    planPause: { status: planPause ? 'armed' : 'off' },
    totalCost: 0,
    avgLatency: 0,
    successRate: 0,
    completedCount: 0,
  }
}

// ── Compute derived metrics ──────────────────────────────────────────────────

function computeDerivedMetrics(tasks: DemoTask[], attempts: DemoAttempt[]): {
  totalCost: number
  avgLatency: number
  successRate: number
  completedCount: number
} {
  // Cost and success count every finished attempt, failed ones included
  const { totalCost, successRate } = summarizeAttempts(attempts)
  const records = completedTaskRecords(attempts)
  const avgLatency =
    records.length > 0
      ? records.reduce((sum, r) => sum + r.duration, 0) / records.length
      : 0
  const completedCount = tasks.filter(t => t.status === 'done').length

  return { totalCost, avgLatency, successRate, completedCount }
}

function closeAttempt(
  attempts: DemoAttempt[],
  taskId: string,
  endedAt: number,
  outcome: 'succeeded' | 'failed',
  cost: number,
): DemoAttempt[] {
  return attempts.map(a =>
    a.taskId === taskId && a.endedAt === null ? { ...a, endedAt, outcome, cost } : a,
  )
}

// ── Filter memories by elapsed time ──────────────────────────────────────────

function filterMemories(elapsed: number): DemoMemoryEntry[] {
  return INITIAL_MEMORIES.filter(m => m.appearsAt <= elapsed)
}

// ── Apply a single timeline action to state ──────────────────────────────────

function applyAction(
  state: SimulationState,
  action: TimelineAction,
  time: number, // scripted time of the entry, so evidence never depends on the tick
): SimulationState {
  switch (action.type) {
    case 'start_sprint':
      return { ...state, phase: 'planning', paused: false }

    case 'set_phase':
      return { ...state, phase: action.phase }

    case 'set_pipeline':
      return {
        ...state,
        pipeline: { ...state.pipeline, [action.stage]: action.status },
      }

    case 'claim_task': {
      const tasks = state.tasks.map(t =>
        t.id === action.taskId
          ? {
              ...t,
              status: 'claimed' as const,
              agent: state.agents.find(a => a.id === action.agentId)?.name ?? action.agentId,
              model: state.agents.find(a => a.id === action.agentId)?.model ?? '',
              stepsDone: 0,
            }
          : t,
      )
      const agents = state.agents.map(a =>
        a.id === action.agentId
          ? { ...a, status: 'active' as const, currentTaskId: action.taskId }
          : a,
      )
      return { ...state, tasks, agents }
    }

    case 'start_task': {
      const tasks = state.tasks.map(t =>
        t.id === action.taskId ? { ...t, status: 'in_progress' as const } : t,
      )
      const task = tasks.find(t => t.id === action.taskId)
      const attempt: DemoAttempt = {
        taskId: action.taskId,
        attempt: state.attempts.filter(a => a.taskId === action.taskId).length + 1,
        agent: task?.agent ?? '',
        model: task?.model ?? '',
        startedAt: time,
        endedAt: null,
        outcome: 'running',
        cost: 0,
      }
      return { ...state, tasks, attempts: [...state.attempts, attempt] }
    }

    case 'complete_task': {
      const attempts = closeAttempt(state.attempts, action.taskId, time, 'succeeded', action.cost)
      const tasks = state.tasks.map(t =>
        t.id === action.taskId
          ? { ...t, status: 'done' as const, cost: taskCost(attempts, t.id), result: action.result, stepsDone: t.steps }
          : t,
      )
      // Free the agent
      const agents = state.agents.map(a =>
        a.currentTaskId === action.taskId
          ? {
              ...a,
              status: 'idle' as const,
              currentTaskId: null,
              tasksCompleted: a.tasksCompleted + 1,
            }
          : a,
      )
      // Mark trajectory learning if task 5
      const finalTasks = tasks.map(t =>
        t.id === action.taskId && action.taskId === 'task-5'
          ? { ...t, trajectoryLearning: true }
          : t,
      )
      return { ...state, tasks: finalTasks, agents, attempts }
    }

    case 'fail_task': {
      const attempts = closeAttempt(state.attempts, action.taskId, time, 'failed', action.cost)
      const tasks = state.tasks.map(t =>
        t.id === action.taskId
          ? { ...t, status: 'failed' as const, cost: taskCost(attempts, t.id), result: action.reason }
          : t,
      )
      // Free the agent
      const agents = state.agents.map(a =>
        a.currentTaskId === action.taskId
          ? { ...a, status: 'idle' as const, currentTaskId: null }
          : a,
      )
      return { ...state, tasks, agents, attempts }
    }

    case 'escalate_task': {
      const previousAgent = state.agents.find(a => a.id === action.fromAgent)
      const tasks = state.tasks.map(t =>
        t.id === action.taskId
          ? {
              ...t,
              status: 'pending' as const,
              escalated: true,
              escalatedFrom: previousAgent?.name,
              agent: '',
              model: '',
              stepsDone: 0,
            }
          : t,
      )
      // Free the old agent
      const agents = state.agents.map(a =>
        a.id === action.fromAgent
          ? { ...a, status: 'idle' as const, currentTaskId: null }
          : a,
      )
      return { ...state, tasks, agents }
    }

    case 'add_event':
      return { ...state, events: [...state.events, action.event] }

    case 'add_run_summary': {
      const detail = runSummaryText(state.tasks, state.attempts)
      return { ...state, events: [...state.events, { time, type: 'sprint', detail }] }
    }

    default:
      return state
  }
}

// ── Step progress animation ──────────────────────────────────────────────────
// For in-progress tasks, smoothly increment stepsDone toward steps total.

function animateStepProgress(tasks: DemoTask[], speed: SpeedMultiplier): DemoTask[] {
  return tasks.map(t => {
    if (t.status !== 'in_progress' || t.stepsDone >= t.steps) return t
    // Increment by a fraction proportional to speed
    const increment = (speed * 0.15)
    const newStepsDone = Math.min(t.stepsDone + increment, t.steps - 1)
    return { ...t, stepsDone: newStepsDone }
  })
}

// ── Hook Interface ───────────────────────────────────────────────────────────

export interface SimulationControls {
  approvePlan: () => void
  readPlan: (open: boolean) => void
  play: () => void
  pause: () => void
  togglePlayPause: () => void
  setSpeed: (speed: SpeedMultiplier) => void
  reset: () => void
  replay: () => void
}

export interface UseSimulationReturn {
  state: SimulationState
  controls: SimulationControls
}

// ── The Hook ─────────────────────────────────────────────────────────────────

export function useSimulation(
  { planPause = PLAN_PAUSE_ENABLED }: { planPause?: boolean } = {},
): UseSimulationReturn {
  const [state, setState] = useState<SimulationState>(() => initialState(planPause))

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // ── Tick function ────────────────────────────────────────────────────────
  // Uses prev.elapsed to determine which events to process — no mutable refs.
  // This is StrictMode-safe: calling the updater twice with the same prev
  // produces the same result.

  const tick = useCallback(() => {
    const now = performance.now()
    setState(prev => {
      if (prev.paused || prev.phase === 'idle' || prev.phase === 'complete') {
        return prev
      }

      const held = stepPlanPause(prev, now)
      if (held) return held

      // Advance elapsed time
      const prevElapsed = prev.elapsed
      // Rounded so repeated 0.1 steps stay on the script's time grid
      const nextTick = Math.round((prevElapsed + SECONDS_PER_TICK * prev.speed) * 100) / 100
      const elapsed = Math.min(SCRIPT_END, nextTick)

      let next: SimulationState = { ...prev, elapsed }

      // Process timeline entries in the window (prevElapsed, elapsed]
      // For the very first tick (prevElapsed === 0), also include time === 0
      for (const entry of TIMELINE) {
        if (entry.time > elapsed) break
        const isNew = prevElapsed === 0
          ? entry.time <= elapsed       // first tick: include time=0
          : entry.time > prevElapsed && entry.time <= elapsed
        if (isNew) {
          for (const action of entry.actions) {
            next = applyAction(next, action, entry.time)
          }
          if (next.planPause.status === 'armed' && next.pipeline.plan === 'done') {
            return startPlanPause(next, entry.time, now)
          }
        }
      }

      // Animate step progress for in-progress tasks
      next = { ...next, tasks: animateStepProgress(next.tasks, next.speed) }

      // Update visible memories based on elapsed time
      next = { ...next, memories: filterMemories(elapsed) }

      // Recompute derived metrics
      const metrics = computeDerivedMetrics(next.tasks, next.attempts)
      next = { ...next, ...metrics }

      return next
    })
  }, [])

  // ── Interval management ──────────────────────────────────────────────────

  useEffect(() => {
    intervalRef.current = setInterval(tick, TICK_INTERVAL_MS)
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [tick])

  // ── Controls ─────────────────────────────────────────────────────────────

  const approvePlan = useCallback(() => {
    const now = performance.now()
    setState(prev => finishPlanPause(prev, now))
  }, [])

  const readPlan = useCallback((open: boolean) => {
    const now = performance.now()
    setState(prev => setPlanReading(prev, open, now))
  }, [])

  const play = useCallback(() => {
    const now = performance.now()
    setState(prev => {
      if (prev.phase === 'idle') {
        return { ...prev, paused: false, phase: 'planning' as SimPhase }
      }
      return setPlaybackPaused(prev, false, now)
    })
  }, [])

  const pause = useCallback(() => {
    const now = performance.now()
    setState(prev => setPlaybackPaused(prev, true, now))
  }, [])

  const togglePlayPause = useCallback(() => {
    const now = performance.now()
    setState(prev => {
      if (prev.phase === 'idle') {
        return { ...prev, paused: false, phase: 'planning' as SimPhase }
      }
      if (prev.phase === 'complete') {
        return prev
      }
      return setPlaybackPaused(prev, !prev.paused, now)
    })
  }, [])

  const setSpeed = useCallback((speed: SpeedMultiplier) => {
    setState(prev => ({ ...prev, speed }))
  }, [])

  const reset = useCallback(() => {
    setState(initialState(planPause))
  }, [planPause])

  const replay = useCallback(() => {
    const fresh = initialState(planPause)
    setState({ ...fresh, paused: false, phase: 'planning' as SimPhase })
  }, [planPause])

  return {
    state,
    controls: { approvePlan, readPlan, play, pause, togglePlayPause, setSpeed, reset, replay },
  }
}
