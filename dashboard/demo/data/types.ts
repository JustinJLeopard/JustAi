/**
 * JustAi Demo — Type Definitions
 *
 * Pure type definitions for the self-contained interactive demo.
 * No runtime code — imports only TypeScript types.
 */

// ── Task & Agent Types ───────────────────────────────────────────────────────

export type DemoTaskStatus = 'pending' | 'claimed' | 'in_progress' | 'done' | 'failed'

export interface DemoTask {
  id: string
  name: string
  agent: string
  model: string
  status: DemoTaskStatus
  cost: number
  steps: number
  stepsDone: number
  escalated: boolean
  escalatedFrom?: string
  trajectoryLearning: boolean
  payload: string
  result: string
}

export interface DemoAgent {
  id: string
  name: string
  model: string
  status: 'idle' | 'active'
  tasksCompleted: number
  currentTaskId: string | null
}

// ── Control-plane Types ──────────────────────────────────────────────────────

export type ControlPlaneStage = 'intent' | 'plan' | 'execute' | 'review' | 'synthesize'

export type StageStatus = 'idle' | 'active' | 'done'

export interface ControlPlaneState {
  intent: StageStatus
  plan: StageStatus
  execute: StageStatus
  review: StageStatus
  synthesize: StageStatus
}

// ── Memory & Events ──────────────────────────────────────────────────────────

/** One run of one task. Kept after a retry, so failures stay on the record. */
export interface DemoAttempt {
  taskId: string
  attempt: number // 1-based per task
  agent: string
  model: string
  startedAt: number // simulated seconds
  endedAt: number | null
  outcome: 'running' | 'succeeded' | 'failed'
  cost: number
}

/** A deadline, or the time left while the clock is paused. */
export interface PlanPauseClock {
  resumeAt: number | null
  remainingMs: number
}

/** Hold at the planning boundary, or 'off' when disabled. */
export type PlanPause =
  | { status: 'off' | 'armed' }
  | ({ status: 'intro' } & PlanPauseClock)
  | ({ status: 'waiting'; reading: boolean; startedAt: number } & PlanPauseClock)
  | { status: 'done'; response: 'visitor' | 'timeout' }

export interface DemoMemoryEntry {
  id: string
  key: string
  value: string
  category: string
  appearsAt: number // seconds into simulation when this memory appears
}

export interface DemoEvent {
  time: number
  type: string
  detail: string
}

// ── Simulation State Machine ─────────────────────────────────────────────────

export type SimPhase = 'idle' | 'planning' | 'executing' | 'reviewing' | 'complete'

export type SpeedMultiplier = 0.5 | 1 | 2

export interface SimulationState {
  phase: SimPhase
  elapsed: number        // seconds elapsed in simulation time
  speed: SpeedMultiplier
  paused: boolean
  tasks: DemoTask[]
  agents: DemoAgent[]
  pipeline: ControlPlaneState
  memories: DemoMemoryEntry[]
  events: DemoEvent[]
  attempts: DemoAttempt[]
  planPause: PlanPause
  totalCost: number
  avgLatency: number
  successRate: number
  completedCount: number
}

// ── Timeline Actions ─────────────────────────────────────────────────────────

export type TimelineAction =
  | { type: 'start_sprint' }
  | { type: 'set_phase'; phase: SimPhase }
  | { type: 'set_pipeline'; stage: ControlPlaneStage; status: StageStatus }
  | { type: 'claim_task'; taskId: string; agentId: string }
  | { type: 'start_task'; taskId: string }
  | { type: 'complete_task'; taskId: string; cost: number; result: string }
  | { type: 'fail_task'; taskId: string; cost: number; reason: string }
  | { type: 'escalate_task'; taskId: string; fromAgent: string; toAgent: string; newModel: string }
  | { type: 'add_event'; event: DemoEvent }
  | { type: 'add_run_summary' }

export interface TimelineEntry {
  time: number           // seconds into simulation
  actions: TimelineAction[]
}

// ── Chart Data ───────────────────────────────────────────────────────────────

/** A completed task, measured across all of its attempts. */
export interface TaskRecord {
  taskId: string
  attempts: DemoAttempt[]
  startedAt: number
  endedAt: number
  duration: number // first start to finish, retry gap included
  retryGap: number
  cost: number // all attempts
}

// ── Trajectory Replay ────────────────────────────────────────────────────────

export interface TrajectoryCommand {
  taskId: string
  step: number
  tool: 'bash' | 'edit' | 'escalation' | 'memory' // only 'bash' is a shell command
  command: string
  output: string
  returnCode: number // shown as an exit code for 'bash' only
  timestamp: number // simulated seconds
}

// ── View Navigation ──────────────────────────────────────────────────────────

export type DemoView =
  | 'mission-control'
  | 'task-board'
  | 'pipeline'
  | 'agents'
  | 'memory'
  | 'trajectory'
  | 'metrics'
