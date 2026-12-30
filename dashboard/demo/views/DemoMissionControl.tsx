/**
 * JustAi Demo — Mission Control View
 *
 * Full Mission Control dashboard for the interactive demo.
 * Mirrors the real MissionControl.tsx layout and styling but reads
 * all data from SimulationState instead of live control-plane API data.
 */

import type { SimulationState, DemoView, DemoTask, ControlPlaneStage, StageStatus } from '../data/types'
import {
  completedTaskRecords, failedAttemptsLabel, finishedAttempts, summarizeAttempts,
} from '../data/metrics'
import { SAMPLE_TASK_COSTS } from '../data/sprint-timeline'
import { PLAN_PAUSE_OUTCOME } from '../hooks/previewPause'

// ── Props ───────────────────────────────────────────────────────────────────

export interface DemoMissionControlProps {
  state: SimulationState
  onNavigate: (view: DemoView) => void
  // Triggered by the "+ New Run" button — restarts the sprint from t=0.
  // Wired to useSimulation().controls.replay() in JustAiDemo.
  onNewRun: () => void
  onApprovePlan: () => void
  onReadPlan: (open: boolean) => void
}

// ── Label while no task is running ──────────────────────────────────────────

function idleLabel(state: SimulationState): string {
  if (state.phase === 'complete') return 'Sample run complete'
  if (state.phase === 'planning') return state.pipeline.plan === 'done' ? 'Plan ready' : 'Planning'
  if (state.phase === 'reviewing') {
    if (state.pipeline.synthesize === 'active') return 'Synthesizing results'
    if (state.pipeline.synthesize === 'done') return 'Synthesis complete'
    return 'Reviewing results'
  }
  if (state.phase === 'executing') {
    if (state.completedCount === state.tasks.length) return 'Tasks done, review next'
    const escalating = state.tasks.some(
      t => t.status === 'failed' || (t.escalated && t.status !== 'done'),
    )
    if (escalating) return 'Escalating after a failed attempt'
    if (state.tasks.some(t => t.status === 'claimed')) return 'Starting claimed tasks'
    return 'Between tasks'
  }
  return 'Not started'
}

// ── Mini Sparkline ──────────────────────────────────────────────────────────

function MiniSparkline({ points, color }: { points: number[]; color: string }) {
  if (points.length === 0) return null
  const max = Math.max(...points, 1)
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 20, marginTop: 6 }}>
      {points.map((v, i) => (
        <div
          key={i}
          style={{
            width: 4,
            borderRadius: 1,
            background: color,
            opacity: 0.5 + (v / max) * 0.5,
            height: `${Math.max(2, (v / max) * 100)}%`,
            transition: 'height 0.3s ease',
          }}
        />
      ))}
    </div>
  )
}

// ── Stat Card ───────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  color,
  subText,
  sparkline,
  sparklineColor,
}: {
  label: string
  value: string
  color: string
  subText: string
  sparkline?: number[]
  sparklineColor?: string
}) {
  return (
    <div
      className="panel"
      style={{ padding: 'var(--sp-4)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
    >
      <div>
        <div
          style={{
            fontSize: 10,
            fontWeight: 500,
            textTransform: 'uppercase',
            letterSpacing: '1.5px',
            color: 'var(--text-dim)',
            marginBottom: 6,
          }}
        >
          {label}
        </div>
        <div
          style={{
            fontSize: 28,
            fontWeight: 200,
            color,
            fontVariantNumeric: 'tabular-nums',
            lineHeight: 1.1,
          }}
        >
          {value}
        </div>
        <div
          style={{
            fontSize: 11,
            fontWeight: 300,
            color: 'var(--text-muted)',
            marginTop: 4,
          }}
        >
          {subText}
        </div>
      </div>
      {sparkline && sparklineColor && (
        <MiniSparkline points={sparkline} color={sparklineColor} />
      )}
    </div>
  )
}

// ── Pipeline Stage Dot ──────────────────────────────────────────────────────

function ControlPlaneStageDot({
  name,
  status,
}: {
  name: string
  status: StageStatus
}) {
  const dotColor =
    status === 'done' ? 'var(--emerald-500)' :
    status === 'active' ? 'var(--amber-500)' :
    'var(--text-dim)'

  const dotShadow =
    status === 'done' ? '0 0 6px var(--emerald-glow)' :
    status === 'active' ? '0 0 6px rgba(245,158,11,0.3)' :
    'none'

  const labelColor =
    status === 'done' ? 'var(--emerald-400)' :
    status === 'active' ? 'var(--amber-500)' :
    'var(--text-dim)'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <div
        style={{
          width: 10,
          height: 10,
          borderRadius: '50%',
          background: dotColor,
          boxShadow: dotShadow,
          transition: 'all 0.3s ease',
          animation: status === 'active' ? 'pulse-live 2s ease-in-out infinite' : undefined,
        }}
      />
      <span
        style={{
          fontSize: 10,
          fontWeight: 400,
          color: labelColor,
          textTransform: 'uppercase',
          letterSpacing: '1px',
          transition: 'color 0.3s ease',
        }}
      >
        {name}
      </span>
    </div>
  )
}

// ── Service Row ─────────────────────────────────────────────────────────────

// Illustrative rows only: nothing is probed, so no health is shown.
function ServiceRow({ name, detail }: { name: string; detail: string }) {
  return (
    <div className="demo-service-row">
      <span className="demo-service-dot" aria-hidden />
      <span className="demo-service-name">{name}</span>
      <span className="demo-service-address">{detail}</span>
      <span className="demo-service-sample">sample</span>
    </div>
  )
}

// ── Main Component ──────────────────────────────────────────────────────────

export function DemoMissionControl({ state, onNavigate, onNewRun, onApprovePlan, onReadPlan }: DemoMissionControlProps) {
  const summary = summarizeAttempts(state.attempts)
  const failedLabel = failedAttemptsLabel(summary)
  const modelsUsed = new Set(state.attempts.map(a => a.model)).size

  // ── Derived data ────────────────────────────────────────────────────────
  const activeAgents = state.agents.filter(a => a.status === 'active')
  const activeRuns = state.phase !== 'idle' && state.phase !== 'complete' ? 1 : 0
  const activeTasks = state.tasks.filter(t => t.status === 'in_progress' || t.status === 'claimed')

  // Active task: first in-progress task
  const activeTask: DemoTask | null = state.tasks.find(t => t.status === 'in_progress') ?? null
  const isEscalating = activeTask?.escalated === true && activeTask?.status === 'in_progress'
  const isComplete = state.phase === 'complete'
  const waitingForYes = state.planPause.status === 'waiting'
  const readingPlan = state.planPause.status === 'waiting' && state.planPause.reading
  const approvalNote = state.planPause.status === 'done' && !isComplete
    ? PLAN_PAUSE_OUTCOME[state.planPause.response]
    : ''

  // Sparklines use recorded attempts only; they stay empty until there are some
  const records = completedTaskRecords(state.attempts)
  const doneSparkline = records.map((_, i) => i + 1)
  const latencySparkline = records.map(r => r.duration)
  const costSparkline = finishedAttempts(state.attempts).map((_, i, all) =>
    all.slice(0, i + 1).reduce((sum, a) => sum + a.cost, 0),
  )

  // Control-plane stages array
  const controlPlaneStages: { name: string; key: ControlPlaneStage }[] = [
    { name: 'Intent', key: 'intent' },
    { name: 'Plan', key: 'plan' },
    { name: 'Execute', key: 'execute' },
    { name: 'Review', key: 'review' },
    { name: 'Synthesize', key: 'synthesize' },
  ]

  // Run status label
  const runPhaseLabel =
    state.phase === 'idle' ? 'Idle' :
    isComplete ? 'Complete' :
    state.phase === 'planning' ? idleLabel(state) :
    state.phase === 'executing' ? 'Executing' :
    state.phase === 'reviewing' ? idleLabel(state) :
    'Active'

  // Progress bar
  const progressPct = activeTask
    ? Math.min(95, Math.max(5, (activeTask.stepsDone / Math.max(activeTask.steps, 1)) * 100))
    : 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-6)' }}>

      {/* ── Page Header ─────────────────────────────────────────────────── */}
      <div className="demo-mission-heading" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-3)', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 200, color: 'var(--text-primary)', letterSpacing: '0.3px', margin: 0 }}>
            Mission Control
          </h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', marginTop: 5, fontSize: 12, color: 'var(--text-muted)', fontWeight: 300 }}>
            <div style={{
              width: 5, height: 5, borderRadius: '50%',
              background: 'var(--rose-500)',
              animation: 'pulse-live 2s ease-in-out infinite',
              flexShrink: 0,
            }} />
            <span>Scripted walkthrough</span>
            <span>
              · {activeAgents.length} agent{activeAgents.length !== 1 ? 's' : ''} active
            </span>
          </div>
        </div>

        {!isComplete && <div style={{ display: 'flex', gap: 'var(--sp-2)', alignItems: 'center' }}>
          <button
            onClick={onNewRun}
            aria-label="Start a new run — restart the sprint simulation from the beginning"
            style={{
              padding: '8px 16px',
              borderRadius: 'var(--r-sm)',
              fontSize: 12, fontWeight: 400,
              cursor: 'pointer',
              transition: 'all var(--t-fast)',
              border: '1px solid rgba(244,63,94,0.2)',
              fontFamily: 'var(--font-sans)',
              letterSpacing: '0.2px',
              background: 'rgba(244,63,94,0.1)',
              color: 'var(--rose-400)',
            }}
          >
            + New Run
          </button>
        </div>}
      </div>

      {/* ── Metrics Grid (5 columns) ────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 'var(--sp-3)' }}>
        <StatCard
          label="Sample Run"
          value="1"
          color="var(--rose-400)"
          subText={runPhaseLabel.toLowerCase()}
        />
        <StatCard
          label="Tasks Done"
          value={`${state.completedCount}/${state.tasks.length}`}
          color="var(--emerald-400)"
          subText={`${activeTasks.length} active now`}
          sparkline={doneSparkline}
          sparklineColor="var(--emerald-500)"
        />
        <StatCard
          label="Attempt Success"
          value={summary.finished > 0 ? `${state.successRate.toFixed(0)}%` : '--'}
          color="var(--emerald-400)"
          subText={summary.finished > 0
            ? `${summary.succeeded}/${summary.finished} attempts${failedLabel ? ` · ${failedLabel}` : ''}`
            : 'no data yet'}
        />
        <StatCard
          label="Sample Run Cost"
          value={`$${state.totalCost.toFixed(2)}`}
          color="var(--gold-300)"
          subText={summary.finished > 0
            ? `all attempts${summary.failed > 0 ? `, incl. $${summary.failedCost.toFixed(2)} failed` : ''}`
            : 'no data yet'}
          sparkline={costSparkline}
          sparklineColor="var(--gold-400)"
        />
        <StatCard
          label="Avg Latency"
          value={state.avgLatency > 0 ? `${state.avgLatency.toFixed(1)}s` : '--'}
          color="var(--rose-400)"
          subText={state.avgLatency > 0 ? 'per task, first start to finish' : 'no data yet'}
          sparkline={latencySparkline}
          sparklineColor="var(--rose-400)"
        />
      </div>

      {/* ── Active Control Plane Panel ───────────────────────────────────── */}
      <div className="panel panel-pad">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--sp-4)' }}>
          <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-secondary)', letterSpacing: '1.5px', textTransform: 'uppercase' }}>
            Active Control Plane
          </span>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 'var(--sp-1)',
            fontSize: 11, fontWeight: 400,
            fontFamily: 'var(--font-mono)',
            padding: '3px 10px', borderRadius: 'var(--r-sm)',
            background: 'var(--rose-glow)',
            color: 'var(--rose-400)',
            letterSpacing: '0.3px',
          }}>
            <div style={{
              width: 5, height: 5, borderRadius: '50%',
              background: 'var(--rose-400)',
              animation: activeRuns > 0 ? 'pulse-live 2s ease-in-out infinite' : undefined,
              opacity: activeRuns > 0 ? 1 : 0.3,
            }} />
            Sample run · {runPhaseLabel}
          </div>
        </div>

        {/* Control-plane stages (horizontal) */}
        <div className="demo-stages">
          {controlPlaneStages.map((stage, i) => (
            <div key={stage.key} className="demo-stage">
              <ControlPlaneStageDot
                name={stage.name}
                status={state.pipeline[stage.key]}
              />
              {i < controlPlaneStages.length - 1 && (
                <div className="demo-stage-line" style={{
                  height: 1,
                  background:
                    state.pipeline[controlPlaneStages[i + 1].key] !== 'idle'
                      ? 'var(--emerald-500)'
                      : state.pipeline[stage.key] === 'active' || state.pipeline[stage.key] === 'done'
                        ? 'var(--border-default)'
                        : 'var(--border-subtle)',
                  margin: '0 var(--sp-3)',
                  marginBottom: 22,
                  transition: 'background 0.3s ease',
                }} />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* ── Active Task Banner ───────────────────────────────────────────── */}
      <div className="demo-mission-task" data-plan-prompt={waitingForYes || approvalNote !== '' || isComplete} style={{
        padding: 'var(--sp-4)',
        borderRadius: 'var(--r-md)',
        background: isEscalating
          ? 'linear-gradient(135deg, rgba(245,158,11,0.08) 0%, rgba(245,158,11,0.03) 100%)'
          : 'linear-gradient(135deg, rgba(244,63,94,0.08) 0%, rgba(244,63,94,0.03) 100%)',
        border: isEscalating
          ? '1px solid rgba(245,158,11,0.15)'
          : '1px solid rgba(244,63,94,0.1)',
        transition: 'all 0.3s ease',
      }}>
        {!waitingForYes && <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', marginBottom: 'var(--sp-3)' }}>
          {activeTask && (
            <div style={{
              width: 6, height: 6, borderRadius: '50%',
              background: isEscalating ? 'var(--amber-500)' : 'var(--rose-500)',
              animation: 'pulse-live 2s ease-in-out infinite',
              flexShrink: 0,
            }} />
          )}
          <div style={{ fontSize: 14, fontWeight: 300, color: 'var(--text-primary)', lineHeight: 1.55 }}>
            {activeTask ? activeTask.name : idleLabel(state)}
          </div>
        </div>}
        <div role="status" className="demo-plan-outcome" data-waiting={waitingForYes}>
          {waitingForYes ? 'Waiting for your yes' : approvalNote}
        </div>

        {waitingForYes && (
          <div className="demo-plan-approval">
            <button type="button" onClick={onApprovePlan}>Yes, go</button>
            <span>{readingPlan ? 'Countdown paused while the plan is open.' : 'The demo goes on if you don’t click.'}</span>
            <details open={readingPlan} onToggle={event => onReadPlan(event.currentTarget.open)}>
              <summary>{readingPlan ? 'Hide the plan' : 'Show the plan'}</summary>
              <ol>{state.tasks.map(task => (
                <li key={task.id}>
                  <div className="demo-plan-task-price">
                    <span>{task.name}</span>
                    <span>${(SAMPLE_TASK_COSTS.get(task.id) ?? 0).toFixed(2)}</span>
                  </div>
                </li>
              ))}</ol>
              <p className="demo-plan-total">
                Sample total ${state.tasks.reduce((sum, task) => sum + (SAMPLE_TASK_COSTS.get(task.id) ?? 0), 0).toFixed(2)}
              </p>
            </details>
          </div>
        )}
        {isComplete && (
          <div className="demo-plan-approval demo-sample-ending">
            <p>
              {state.completedCount} of {state.tasks.length} sample tasks finished.{' '}
              {summary.succeeded} of {summary.finished} attempts succeeded.{' '}
              {summary.recovered > 0 && (summary.recovered === 1
                ? '1 failed attempt was recovered. '
                : `${summary.recovered} failed attempts were recovered. `)}
              Sample cost ${state.totalCost.toFixed(2)}.
            </p>
            <button type="button" onClick={onNewRun}>Run it again</button>
          </div>
        )}
        {activeTask && (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-5)' }}>
              {[
                { k: 'Agent', v: activeTask.agent || '--', cls: 'rose' as const },
                { k: 'Model', v: activeTask.model || 'worker-standard', cls: 'mono' as const },
                { k: 'Step', v: `${Math.floor(activeTask.stepsDone)}/${activeTask.steps}`, cls: 'mono' as const },
                { k: 'Cost so far', v: activeTask.cost > 0 ? `$${activeTask.cost.toFixed(3)}` : '$--', cls: 'gold' as const },
              ].map(({ k, v, cls }) => (
                <span key={k} style={{ fontSize: 11, fontWeight: 300, color: 'var(--text-muted)' }}>
                  {k}{' '}
                  <span style={{
                    fontWeight: 400,
                    color:
                      cls === 'rose' ? 'var(--rose-400)' :
                      cls === 'gold' ? 'var(--gold-300)' :
                      'var(--text-secondary)',
                    fontFamily: cls === 'mono' ? 'var(--font-mono)' : undefined,
                    fontSize: cls === 'mono' ? 10.5 : undefined,
                  }}>
                    {v}
                  </span>
                </span>
              ))}
              {isEscalating && (
                <span style={{
                  fontSize: 10,
                  fontWeight: 500,
                  color: 'var(--amber-500)',
                  textTransform: 'uppercase',
                  letterSpacing: '1px',
                  padding: '2px 8px',
                  borderRadius: 'var(--r-sm)',
                  background: 'rgba(245,158,11,0.12)',
                  border: '1px solid rgba(245,158,11,0.2)',
                }}>
                  Escalated
                </span>
              )}
            </div>

            {/* Progress bar */}
            <div style={{ marginTop: 'var(--sp-3)', height: 3, borderRadius: 2, background: 'var(--bg-track)', overflow: 'hidden' }}>
              <div style={{
                height: '100%',
                borderRadius: 2,
                background: isEscalating
                  ? 'linear-gradient(90deg, var(--amber-500), var(--gold-400))'
                  : 'linear-gradient(90deg, var(--rose-600), var(--rose-400))',
                boxShadow: isEscalating
                  ? '0 0 8px rgba(245,158,11,0.2)'
                  : '0 0 8px rgba(244,63,94,0.2)',
                width: `${progressPct}%`,
                transition: 'width 1s cubic-bezier(0.16,1,0.3,1)',
                position: 'relative',
              }}>
                <div style={{
                  position: 'absolute',
                  right: 0, top: -1, bottom: -1,
                  width: 20,
                  background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.15))',
                  animation: 'shimmer 2s ease-in-out infinite',
                }} />
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Services + Recent Runs (2 columns) ───────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', gap: 'var(--sp-3)' }}>

        {/* Services */}
        <div className="panel panel-pad">
          <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-secondary)', letterSpacing: '1.5px', textTransform: 'uppercase', marginBottom: 'var(--sp-4)' }}>
            Services
          </div>
          <ServiceRow name="Control-plane API" detail="localhost:3000" />
          <ServiceRow name="LiteLLM" detail="localhost:4000" />
          <ServiceRow name="orchestrator-flow MCP" detail="localhost:3100" />
          <ServiceRow name="LangFuse" detail="localhost:3010" />
        </div>

        {/* Recent Runs */}
        <div className="panel panel-pad">
          <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-secondary)', letterSpacing: '1.5px', textTransform: 'uppercase', marginBottom: 'var(--sp-4)' }}>
            Recent Runs
          </div>

          <div className="demo-scroll-x" role="region" aria-label="Recent Runs" tabIndex={0}>
          <div style={{ minWidth: 430 }}>
          {/* Table header */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '8px minmax(0, 1fr) 100px 46px 46px 46px',
            gap: 'var(--sp-3)',
            paddingBottom: 'var(--sp-2)',
            borderBottom: '1px solid var(--border-default)',
            marginBottom: 'var(--sp-1)',
          }}>
            {['', 'Goal', 'Models', 'Tasks', 'Cost', 'Time'].map((h, i) => (
              <span key={i} style={{
                fontSize: 10, fontWeight: 500,
                color: 'var(--text-dim)',
                textTransform: 'uppercase',
                letterSpacing: '1.5px',
                textAlign: i > 2 ? 'right' : undefined,
              }}>
                {h}
              </span>
            ))}
          </div>

          {/* Single run row: current sprint */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '8px minmax(0, 1fr) 100px 46px 46px 46px',
            gap: 'var(--sp-3)',
            alignItems: 'center',
            padding: '9px 0',
            borderBottom: '1px solid var(--border-subtle)',
            fontSize: 12,
            cursor: 'pointer',
            transition: 'background var(--t-fast)',
          }}>
            <div style={{
              width: 6, height: 6, borderRadius: '50%',
              background: activeRuns > 0 ? 'var(--rose-400)' : 'var(--emerald-500)',
              animation: activeRuns > 0 ? 'pulse-live 2s ease-in-out infinite' : undefined,
            }} />
            <span style={{ fontWeight: 400, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Sample run
            </span>
            <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>
              {modelsUsed}
            </span>
            <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 10.5, textAlign: 'right' }}>
              {state.completedCount}/{state.tasks.length}
            </span>
            <span style={{ fontWeight: 400, color: 'var(--gold-300)', fontFamily: 'var(--font-mono)', fontSize: 10.5, textAlign: 'right' }}>
              ${state.totalCost.toFixed(2)}
            </span>
            <span style={{ fontWeight: 300, color: 'var(--text-muted)', fontSize: 11, textAlign: 'right' }}>
              {state.elapsed > 0 ? `${state.elapsed.toFixed(1)}s` : '--'}
            </span>
          </div>
          </div>
          </div>
        </div>
      </div>
    </div>
  )
}
