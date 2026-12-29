/**
 * JustAi Demo — Observability View
 *
 * Cost, latency, and quality metrics from simulated LangFuse traces.
 * Uses Recharts for chart rendering, matching the real Observability view
 * styling and patterns.
 */

import { useMemo } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { TASK_LABELS } from '../data/sprint-timeline'
import {
  completedTaskRecords, failedAttemptsLabel, finishedAttempts, summarizeAttempts,
} from '../data/metrics'
import type { SimulationState } from '../data/types'

// ── Props ───────────────────────────────────────────────────────────────────

export interface DemoObservabilityProps {
  state: SimulationState
}

// ── Model-to-color mapping ──────────────────────────────────────────────────

const MODEL_COLORS: Record<string, string> = {
  'orchestrator-large': '#f43f5e',  // rose
  'worker-standard': '#38bdf8',          // sky
}

const FAILED_COLOR = '#f59e0b'  // amber, distinct from both models

// ── Section label ───────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: string }) {
  return (
    <div style={{
      fontSize: 10, fontWeight: 500,
      color: 'var(--text-muted)',
      textTransform: 'uppercase',
      letterSpacing: '1.8px',
      marginBottom: 'var(--sp-3)',
    }}>
      {children}
    </div>
  )
}

// ── Chart tooltip ───────────────────────────────────────────────────────────

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div style={{
      background: 'var(--bg-popover, #1e1e2e)',
      border: '1px solid var(--border-default, rgba(255,255,255,0.08))',
      borderRadius: 'var(--r-sm, 6px)',
      padding: '8px 12px',
      fontSize: 11, fontWeight: 400,
      color: 'var(--text-primary, #e2e8f0)',
      boxShadow: 'var(--shadow-lg, 0 8px 32px rgba(0,0,0,0.4))',
      backdropFilter: 'blur(24px) saturate(1.2)',
      maxWidth: 280,
    }}>
      <div style={{ color: 'var(--text-muted, #64748b)', marginBottom: 4, fontSize: 10 }}>
        {label}
      </div>
      {payload.map((p: any) => (
        <div key={p.dataKey || p.name} style={{
          display: 'flex', gap: 8, justifyContent: 'space-between',
        }}>
          <span style={{ color: 'var(--text-secondary)' }}>{p.name}</span>
          <span style={{
            fontFamily: 'var(--font-mono, monospace)',
            fontVariantNumeric: 'tabular-nums',
          }}>
            {typeof p.value === 'number'
              ? p.name?.toLowerCase().includes('cost')
                ? `$${p.value.toFixed(3)}`
                : `${p.value.toFixed(1)}s`
              : p.value}
          </span>
        </div>
      ))}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════

export function DemoObservability({ state }: DemoObservabilityProps) {
  const { totalCost, completedCount, avgLatency, successRate } = state
  const summary = useMemo(() => summarizeAttempts(state.attempts), [state.attempts])
  const failedLabel = failedAttemptsLabel(summary)
  const observed = summary.finished > 0

  // One bar per finished attempt, so the failed attempt keeps its own cost
  const costChartData = useMemo(() => {
    return finishedAttempts(state.attempts).map(a => {
      const key = a.taskId.replace('task-', 'T') + (a.attempt > 1 ? `·${a.attempt}` : '')
      return {
        label: `${key}: ${TASK_LABELS[a.taskId]} (${a.outcome})`,
        cost: a.cost,
        model: a.model,
        fill: a.outcome === 'failed' ? FAILED_COLOR : MODEL_COLORS[a.model] || '#38bdf8',
      }
    })
  }, [state.attempts])

  // One bar per completed task, first start to finish
  const latencyChartData = useMemo(() => {
    return completedTaskRecords(state.attempts).map(r => ({
      label: `${r.taskId.replace('task-', 'T')}: ${TASK_LABELS[r.taskId]}`
        + (r.attempts.length > 1 ? ` (${r.attempts.length} attempts)` : ''),
      latency: r.duration,
    }))
  }, [state.attempts])

  // ── Computed metrics ────────────────────────────────────────────────────

  const sortedLatencies = useMemo(() => {
    const vals = latencyChartData.map(d => d.latency).sort((a, b) => a - b)
    return vals
  }, [latencyChartData])

  const p50 = sortedLatencies.length > 0
    ? sortedLatencies[Math.floor(sortedLatencies.length * 0.5)]
    : 0
  const p90 = sortedLatencies.length > 0
    ? sortedLatencies[Math.floor(sortedLatencies.length * 0.9)]
    : 0
  const p99 = sortedLatencies.length > 0
    ? sortedLatencies[Math.min(sortedLatencies.length - 1, Math.floor(sortedLatencies.length * 0.99))]
    : 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-6, 24px)' }}>

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 style={{
            fontSize: 22, fontWeight: 200,
            color: 'var(--text-primary)',
            letterSpacing: '0.3px', margin: 0,
          }}>
            Observability
          </h1>
          <p style={{
            fontSize: 12, color: 'var(--text-muted)',
            marginTop: 5, fontWeight: 300,
          }}>
            Sample cost, latency and quality
          </p>
        </div>
      </div>

      {/* ── Three main panels (Cost / Latency / Quality) ─────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
        gap: 'var(--sp-4, 16px)',
      }}>

        {/* ═══ COST PANEL ═══ */}
        <div className="panel panel-pad">
          <SectionLabel>Sample Run Cost</SectionLabel>
          <div style={{
            fontSize: 32, fontWeight: 200,
            color: 'var(--gold-400, #f59e0b)',
            fontVariantNumeric: 'tabular-nums',
            marginBottom: 'var(--sp-1, 4px)',
          }}>
            ${totalCost.toFixed(2)}
          </div>
          <div style={{
            fontSize: 11, color: 'var(--text-muted)',
            fontWeight: 300, marginBottom: 'var(--sp-4, 16px)',
          }}>
            {completedCount} task{completedCount !== 1 ? 's' : ''} completed
            {summary.failed > 0 && ` · incl. $${summary.failedCost.toFixed(2)} for ${failedLabel}`}
          </div>

          {costChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={costChartData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(255,255,255,0.06)"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 9, fill: '#475569' }}
                  tickFormatter={(v: string) => v.split(':')[0].trim()}
                  axisLine={{ stroke: 'rgba(255,255,255,0.06)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 9, fill: '#475569' }}
                  tickFormatter={(v: number) => `$${v}`}
                  axisLine={false}
                  tickLine={false}
                  width={42}
                />
                <Tooltip content={<ChartTooltip />} />
                <Bar
                  dataKey="cost"
                  name="Cost"
                  radius={[3, 3, 0, 0]}
                  fillOpacity={0.75}
                  shape={(props: any) => {
                    const { x, y, width, height, payload } = props
                    return (
                      <rect
                        x={x}
                        y={y}
                        width={width}
                        height={height}
                        rx={3}
                        ry={3}
                        fill={payload.fill}
                        fillOpacity={0.75}
                      />
                    )
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div style={{
              textAlign: 'center', padding: '32px 16px',
              color: 'var(--text-muted)', fontWeight: 300, fontSize: 13,
            }}>
              Waiting for tasks to complete...
            </div>
          )}

          {/* Model legend */}
          {costChartData.length > 0 && (
            <div style={{
              display: 'flex', flexWrap: 'wrap', gap: '4px 16px', marginTop: 'var(--sp-3, 12px)',
              fontSize: 10, color: 'var(--text-muted)',
            }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{
                  width: 8, height: 8, borderRadius: 2,
                  background: MODEL_COLORS['orchestrator-large'],
                  display: 'inline-block',
                }} />
                orchestrator-large
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{
                  width: 8, height: 8, borderRadius: 2,
                  background: MODEL_COLORS['worker-standard'],
                  display: 'inline-block',
                }} />
                worker-standard
              </span>
              {summary.failed > 0 && (
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{
                    width: 8, height: 8, borderRadius: 2,
                    background: FAILED_COLOR,
                    display: 'inline-block',
                  }} />
                  failed attempt
                </span>
              )}
            </div>
          )}
        </div>

        {/* ═══ LATENCY PANEL ═══ */}
        <div className="panel panel-pad">
          <SectionLabel>Latency</SectionLabel>
          <div style={{
            fontSize: 32, fontWeight: 200,
            color: 'var(--text-primary)',
            fontVariantNumeric: 'tabular-nums',
            marginBottom: 'var(--sp-1, 4px)',
          }}>
            {latencyChartData.length > 0 ? `${avgLatency.toFixed(1)}s` : '\u2014'}
          </div>
          <div style={{
            fontSize: 11, color: 'var(--text-muted)',
            fontWeight: 300, marginBottom: 'var(--sp-4, 16px)',
          }}>
            {latencyChartData.length > 0
              ? `Per task, first start to finish (incl. retry gap). p50: ${p50.toFixed(1)}s \u00B7 p90: ${p90.toFixed(1)}s \u00B7 p99: ${p99.toFixed(1)}s`
              : 'No latency data yet'}
          </div>

          {latencyChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={latencyChartData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(255,255,255,0.06)"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 9, fill: '#475569' }}
                  tickFormatter={(v: string) => v.split(':')[0].trim()}
                  axisLine={{ stroke: 'rgba(255,255,255,0.06)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 9, fill: '#475569' }}
                  tickFormatter={(v: number) => `${v.toFixed(1)}s`}
                  axisLine={false}
                  tickLine={false}
                  width={42}
                />
                <Tooltip content={<ChartTooltip />} />
                <Bar
                  dataKey="latency"
                  name="Latency"
                  fill="#f43f5e"
                  fillOpacity={0.6}
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div style={{
              textAlign: 'center', padding: '32px 16px',
              color: 'var(--text-muted)', fontWeight: 300, fontSize: 13,
            }}>
              Waiting for tasks to complete...
            </div>
          )}
        </div>

        {/* ═══ QUALITY PANEL ═══ */}
        <div className="panel panel-pad">
          <SectionLabel>Quality</SectionLabel>
          <div style={{
            fontSize: 32, fontWeight: 200,
            color: observed && successRate >= 80
              ? 'var(--emerald-400, #34d399)'
              : observed && successRate >= 50
                ? 'var(--amber-500, #f59e0b)'
                : 'var(--text-primary)',
            fontVariantNumeric: 'tabular-nums',
            marginBottom: 'var(--sp-1, 4px)',
          }}>
            {observed ? `${successRate.toFixed(0)}%` : '\u2014'}
          </div>
          <div style={{
            fontSize: 11, color: 'var(--text-muted)',
            fontWeight: 300, marginBottom: 'var(--sp-4, 16px)',
          }}>
            {observed
              ? `${summary.succeeded}/${summary.finished} attempts succeeded${failedLabel ? ` · ${failedLabel}` : ''}`
              : 'No quality data yet'}
          </div>

          {/* Success rate visual bar */}
          {observed ? (
            <div>
              {/* Overall bar */}
              <div style={{
                height: 32, borderRadius: 6, overflow: 'hidden',
                background: 'var(--bg-elevated, rgba(255,255,255,0.03))',
                position: 'relative',
              }}>
                <div style={{
                  height: '100%',
                  width: `${successRate}%`,
                  borderRadius: 6,
                  background: successRate >= 80
                    ? 'linear-gradient(90deg, rgba(52,211,153,0.2), rgba(52,211,153,0.4))'
                    : successRate >= 50
                      ? 'linear-gradient(90deg, rgba(245,158,11,0.2), rgba(245,158,11,0.4))'
                      : 'linear-gradient(90deg, rgba(239,68,68,0.2), rgba(239,68,68,0.4))',
                  transition: 'width 0.5s ease',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }} />
                <div style={{
                  position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 11, fontWeight: 400,
                  color: 'var(--text-primary, #e2e8f0)',
                  letterSpacing: '0.5px',
                }}>
                  {summary.succeeded} succeeded / {summary.failed} failed
                </div>
              </div>

              <div style={{
                marginTop: 'var(--sp-3, 12px)', textAlign: 'center',
                fontSize: 11, color: 'var(--text-muted)',
              }}>
                Current task status
              </div>

              {/* Per-task status dots */}
              <div style={{
                display: 'flex', gap: 6, marginTop: 'var(--sp-3, 12px)',
                justifyContent: 'center',
              }}>
                {state.tasks.map(task => (
                  <div
                    key={task.id}
                    title={`${task.name}: ${task.status}`}
                    style={{
                      width: 12, height: 12, borderRadius: '50%',
                      background: task.status === 'done'
                        ? 'var(--emerald-400, #34d399)'
                        : task.status === 'failed'
                          ? 'var(--red-500, #ef4444)'
                          : task.status === 'in_progress'
                            ? 'var(--amber-500, #f59e0b)'
                            : 'var(--bg-elevated, rgba(255,255,255,0.06))',
                      border: '1px solid var(--text-dim)',
                      transition: 'background 0.3s ease',
                    }}
                  />
                ))}
              </div>
              <div style={{
                display: 'flex', flexWrap: 'wrap', gap: '4px 12px', marginTop: 8,
                justifyContent: 'center',
                fontSize: 9, color: 'var(--text-dim, #64748b)',
              }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                  <span style={{
                    width: 6, height: 6, borderRadius: '50%',
                    background: 'var(--emerald-400)', display: 'inline-block',
                  }} />
                  done
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                  <span style={{
                    width: 6, height: 6, borderRadius: '50%',
                    background: 'var(--amber-500)', display: 'inline-block',
                  }} />
                  running
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                  <span style={{
                    width: 6, height: 6, borderRadius: '50%',
                    background: 'var(--bg-elevated)', display: 'inline-block',
                    border: '1px solid var(--text-dim)',
                  }} />
                  pending
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                  <span style={{
                    width: 6, height: 6, borderRadius: '50%',
                    background: 'var(--red-500)', display: 'inline-block',
                  }} />
                  failed now
                </span>
              </div>
            </div>
          ) : (
            <div style={{
              textAlign: 'center', padding: '32px 16px',
              color: 'var(--text-muted)', fontWeight: 300, fontSize: 13,
            }}>
              Waiting for tasks to complete...
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
