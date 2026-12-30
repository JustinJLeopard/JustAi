/**
 * JustAi Demo — Shared Metrics
 *
 * Every cost, duration and success figure in the demo is calculated here from
 * the attempts the script has recorded so far.
 */

import { PLAN_ESTIMATE_TOTAL } from './sprint-timeline'
import type { DemoAttempt, DemoTask, PlanPause, TaskRecord } from './types'

export interface AttemptSummary {
  finished: number
  succeeded: number
  failed: number
  recovered: number // failed attempts whose task later succeeded
  totalCost: number
  failedCost: number
  successRate: number // percent of finished attempts; 0 when none finished
}

function sumCost(attempts: DemoAttempt[]): number {
  return attempts.reduce((sum, a) => sum + a.cost, 0)
}

function seconds(attempt: DemoAttempt): number {
  return attempt.endedAt === null ? 0 : attempt.endedAt - attempt.startedAt
}

/** Finished attempts, in the order they ended. */
export function finishedAttempts(attempts: DemoAttempt[]): DemoAttempt[] {
  return attempts
    .filter(a => a.endedAt !== null)
    .sort((a, b) => (a.endedAt ?? 0) - (b.endedAt ?? 0))
}

export function summarizeAttempts(attempts: DemoAttempt[]): AttemptSummary {
  const finished = finishedAttempts(attempts)
  const succeeded = finished.filter(a => a.outcome === 'succeeded')
  const failed = finished.filter(a => a.outcome === 'failed')
  const recovered = failed.filter(f => succeeded.some(s => s.taskId === f.taskId && s.attempt > f.attempt))
  return {
    finished: finished.length,
    succeeded: succeeded.length,
    failed: failed.length,
    recovered: recovered.length,
    totalCost: sumCost(finished),
    failedCost: sumCost(failed),
    successRate: finished.length > 0 ? (succeeded.length / finished.length) * 100 : 0,
  }
}

export function taskCost(attempts: DemoAttempt[], taskId: string): number {
  return sumCost(attempts.filter(a => a.taskId === taskId))
}

/** Null until the task has succeeded. Duration runs from first start to finish. */
export function taskRecord(attempts: DemoAttempt[], taskId: string): TaskRecord | null {
  const own = attempts.filter(a => a.taskId === taskId)
  const last = own[own.length - 1]
  if (!last || last.outcome !== 'succeeded' || last.endedAt === null) return null
  const duration = last.endedAt - own[0].startedAt
  return {
    taskId,
    attempts: own,
    startedAt: own[0].startedAt,
    endedAt: last.endedAt,
    duration,
    retryGap: duration - own.reduce((sum, a) => sum + seconds(a), 0),
    cost: sumCost(own),
  }
}

/** Completed tasks, in the order they finished. */
export function completedTaskRecords(attempts: DemoAttempt[]): TaskRecord[] {
  return [...new Set(attempts.map(a => a.taskId))]
    .map(id => taskRecord(attempts, id))
    .filter((r): r is TaskRecord => r !== null)
    .sort((a, b) => a.endedAt - b.endedAt)
}

/** Cumulative failures, worded apart from any task's current status. */
export function failedAttemptsLabel({ failed, recovered }: Pick<AttemptSummary, 'failed' | 'recovered'>): string {
  if (failed === 0) return ''
  const noun = `${failed} failed attempt${failed === 1 ? '' : 's'}`
  return failed === recovered ? `${noun} recovered` : noun
}

export function describeAttempt(attempt: DemoAttempt): string {
  if (attempt.endedAt === null) return `running since ${attempt.startedAt.toFixed(1)}s · ${attempt.model}`
  return `${attempt.outcome} · ${seconds(attempt).toFixed(1)}s · $${attempt.cost.toFixed(2)} · ${attempt.model}`
}

export function runSummaryText(tasks: DemoTask[], attempts: DemoAttempt[]): string {
  const s = summarizeAttempts(attempts)
  const done = tasks.filter(t => t.status === 'done').length
  return [
    `Sprint complete: ${done}/${tasks.length} tasks done`,
    `${s.succeeded}/${s.finished} attempts succeeded`,
    failedAttemptsLabel(s),
    `$${s.totalCost.toFixed(2)} sample run cost`,
  ].filter(Boolean).join(', ')
}

/** The ending in words. The tiles below it carry the counts and the final cost. */
export function endingStory(planPause: PlanPause): string {
  const opening = planPause.status !== 'done' ? ''
    : planPause.response === 'visitor' ? 'You approved the plan. '
    : 'Nobody clicked, so the demo went on by itself. '
  return `${opening}The dashboard task failed on its first try, and a stronger agent fixed it, `
    + `which is why this sample cost more than the plan’s $${PLAN_ESTIMATE_TOTAL.toFixed(2)} estimate.`
}
