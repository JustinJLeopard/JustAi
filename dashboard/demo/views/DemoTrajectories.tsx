/**
 * JustAi Demo — Trajectories View
 *
 * Full Trajectory Viewer for the interactive demo.
 * Three mode tabs: Post-Mortem (default), Learning, Audit.
 * Two-panel layout: file list (left) + content (right).
 *
 * Styled to match dashboard/src/views/TrajectoryViewer.tsx.
 */

import { useState, useMemo } from 'react'
import type { SimulationState, DemoAttempt, DemoTask } from '../data/types'
import { GENERIC_COMMANDS, TRAJECTORY_COMMANDS } from '../data/sprint-timeline'
import { describeAttempt, failedAttemptsLabel, summarizeAttempts, taskRecord } from '../data/metrics'

// ── Types ───────────────────────────────────────────────────────────────────────

type Mode = 'post-mortem' | 'learning' | 'audit'

export interface DemoTrajectoriesProps {
  state: SimulationState
}

// ── Mock data generators ────────────────────────────────────────────────────────

function taskToFileName(task: DemoTask): string {
  return task.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/_+$/, '')
}

function mockFileSize(task: DemoTask): number {
  return task.steps * 2.4 + 8.1 // KB
}

function mockAnalysis(task: DemoTask): string {
  const analyses: Record<string, string> = {
    'task-1': 'Schema design task completed efficiently by orchestrator-planner. The agent created 4 PostgreSQL tables with 12 indexes following a schema-first approach. No escalation needed.',
    'task-2': 'Ingestion API implemented by mini-swe-agent-1 with both REST and WebSocket endpoints. Batch support and rate limiting at 10k events/min were implemented correctly. Validated against 50k test events with zero data loss.',
    'task-3': 'Segmentation engine completed with both rule-based filters and k-means clustering. Six pre-built segments defined. Builder API response time under 200ms meets the performance requirement.',
    'task-4': 'This task required escalation from worker-standard to orchestrator-large after the initial agent exceeded its context window on Recharts v3 heatmap configuration. The escalated agent identified a CSS Grid approach instead of ResponsiveContainer, successfully completing all 5 chart types.',
    'task-5': 'Export functionality leveraged trajectory learning from prior sprint runs. The agent was enriched with CSV streaming and Puppeteer PDF snapshot patterns, completing the task in fewer steps and lower cost than baseline.',
    'task-6': 'Authentication layer implemented with JWT refresh token rotation and 4-role RBAC. Middleware applied to all API routes with per-role rate limiting. Standard implementation with no issues.',
    'task-7': 'WebSocket server implemented with auto-reconnect, heartbeat, and room-based subscriptions. Redis pub/sub backend handles 500 concurrent connections. Clean implementation.',
    'task-8': 'CI pipeline with 47 tests (12 e2e, 35 unit) created using GitHub Actions with PostgreSQL service container. Coverage at 89% exceeds the 80% target.',
  }
  return analyses[task.id] || `Task "${task.name}" completed successfully in ${task.steps} steps.`
}

// ── Shared sub-components (matching TrajectoryViewer.tsx patterns) ───────────

function ModeTab({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '8px 18px',
        borderRadius: 4,
        fontSize: 12,
        fontWeight: active ? 500 : 400,
        color: active ? 'var(--text-primary)' : 'var(--text-muted)',
        cursor: 'pointer',
        transition: 'all var(--t-fast)',
        background: active ? 'var(--bg-elevated)' : 'transparent',
        border: 'none',
        boxShadow: active ? 'var(--shadow-sm)' : 'none',
        fontFamily: 'var(--font-sans)',
        letterSpacing: '0.2px',
      }}
    >
      {label}
    </button>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      fontSize: 9, fontWeight: 600, color: 'var(--text-tertiary)',
      textTransform: 'uppercase' as const, letterSpacing: '0.8px', marginBottom: 4,
    }}>
      {children}
    </div>
  )
}

function MetaTag({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{
        fontSize: 9, color: 'var(--text-tertiary)',
        textTransform: 'uppercase' as const, letterSpacing: '0.8px', fontWeight: 600,
      }}>
        {label}
      </span>
      <span style={{
        fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 500,
        color: color ?? 'var(--text-primary)',
      }}>
        {value}
      </span>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═════════════════════════════════════════════════════════════════════════════════

export function DemoTrajectories({ state }: DemoTrajectoriesProps) {
  const [mode, setMode] = useState<Mode>('post-mortem')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  // Only show tasks that have reached 'done' status
  const doneTasks = useMemo(
    () => state.tasks.filter(t => t.status === 'done'),
    [state.tasks],
  )

  const totalSteps = useMemo(
    () => doneTasks.reduce((sum, t) => sum + t.steps, 0),
    [doneTasks],
  )

  const selectedTask = useMemo(
    () => doneTasks.find(t => t.id === selectedId) ?? null,
    [doneTasks, selectedId],
  )

  return (
    <div className="demo-trajectories">

      {/* ── Header + Mode Tabs ──────────────────────────────────────────── */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 200, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
            Trajectories
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
            {doneTasks.length} file{doneTasks.length !== 1 ? 's' : ''}
            {' \u2014 '}
            {totalSteps} steps
          </div>
        </div>

        <div style={{
          display: 'flex', gap: 2,
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 6, padding: 3,
        }}>
          <ModeTab label="Post-Mortem" active={mode === 'post-mortem'} onClick={() => setMode('post-mortem')} />
          <ModeTab label="Learning" active={mode === 'learning'} onClick={() => setMode('learning')} />
          <ModeTab label="Audit" active={mode === 'audit'} onClick={() => setMode('audit')} />
        </div>
      </div>

      {/* ── Main Layout ─────────────────────────────────────────────────── */}
      <div className="demo-trajectory-split">

        {/* ── Left Panel — File List ────────────────────────────────────── */}
        <div className="demo-trajectory-list" style={{
          background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--r-md)',
        }}>
          <div style={{
            padding: '12px 16px', borderBottom: '1px solid var(--border-subtle)',
            fontSize: 9, fontWeight: 600, color: 'var(--text-tertiary)',
            textTransform: 'uppercase' as const, letterSpacing: '0.8px',
          }}>
            Trajectories ({doneTasks.length})
          </div>

          {doneTasks.length === 0 && (
            <div style={{ padding: '20px 16px', color: 'var(--text-tertiary)', fontSize: 12 }}>
              No completed tasks yet. Tasks appear here as they finish.
            </div>
          )}

          {doneTasks.map(task => {
            const active = selectedId === task.id
            const fileName = taskToFileName(task)
            const record = taskRecord(state.attempts, task.id)
            const failedLabel = failedAttemptsLabel(summarizeAttempts(record?.attempts ?? []))
            const size = mockFileSize(task)

            return (
              <button
                key={task.id}
                onClick={() => setSelectedId(task.id)}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                  textAlign: 'left',
                  padding: '10px 16px',
                  background: active ? 'var(--bg-elevated)' : 'transparent',
                  border: 'none', borderBottom: '1px solid var(--border-subtle)',
                  borderLeft: active ? '2px solid var(--rose-500)' : '2px solid transparent',
                  cursor: 'pointer', transition: 'background var(--t-fast)',
                }}
                onMouseEnter={e => { if (!active) (e.currentTarget).style.background = 'var(--bg-hover)' }}
                onMouseLeave={e => { if (!active) (e.currentTarget).style.background = 'transparent' }}
              >
                {/* Green checkmark */}
                <span style={{
                  fontSize: 14, color: 'var(--emerald-400)', flexShrink: 0,
                }}>
                  &#10003;
                </span>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontSize: 12, fontWeight: active ? 500 : 400,
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const,
                    fontFamily: 'var(--font-mono)',
                  }}>
                    {fileName}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-tertiary)', marginTop: 2 }}>
                    {record ? `finished at ${record.endedAt.toFixed(1)}s` : 'not finished'}
                    {' \u2014 '}
                    {size.toFixed(0)}KB
                    {failedLabel && ` · ${failedLabel}`}
                  </div>
                </div>
              </button>
            )
          })}
        </div>

        {/* ── Right Panel — Content Area ────────────────────────────────── */}
        <div className="demo-trajectory-content">
          {mode === 'post-mortem' && (
            <PostMortemPanel task={selectedTask} attempts={state.attempts} elapsed={state.elapsed} />
          )}
          {mode === 'learning' && (
            <LearningPanel task={selectedTask} />
          )}
          {mode === 'audit' && (
            <AuditPanel task={selectedTask} attempts={state.attempts} />
          )}
        </div>
      </div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════════
// MODE 1: POST-MORTEM
// ═════════════════════════════════════════════════════════════════════════════════

function PostMortemPanel({ task, attempts, elapsed }: {
  task: DemoTask | null
  attempts: DemoAttempt[]
  elapsed: number
}) {
  if (!task) {
    return <EmptyState message="Select a trajectory to analyze" />
  }

  const record = taskRecord(attempts, task.id)

  // Scripted commands recorded by now, or the generic sample for other tasks
  const scripted = TRAJECTORY_COMMANDS.filter(c => c.taskId === task.id)
  const isGeneric = scripted.length === 0
  const commands = isGeneric
    ? GENERIC_COMMANDS.map(c => ({ ...c, timestamp: null }))
    : scripted.filter(c => c.timestamp <= elapsed)

  const statusColor = task.status === 'done'
    ? 'var(--emerald-400)'
    : task.status === 'failed'
      ? 'var(--red-500)'
      : 'var(--amber-500)'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>

      {/* AI Analysis Panel */}
      <div style={{
        background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--r-md)', padding: '14px 20px',
      }}>
        <SectionLabel>AI Analysis</SectionLabel>
        <div style={{ fontSize: 13, fontWeight: 300, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          {mockAnalysis(task)}
        </div>
      </div>

      {/* Metadata Row */}
      <div style={{
        background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--r-md)', padding: '14px 20px',
        display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap',
      }}>
        <MetaTag label="Model" value={task.model || 'worker-standard'} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{
            fontSize: 9, color: 'var(--text-tertiary)',
            textTransform: 'uppercase' as const, letterSpacing: '0.8px', fontWeight: 600,
          }}>Steps</span>
          <span style={{
            fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 500,
            color: 'var(--rose-400)', background: 'var(--rose-glow)',
            padding: '0px 6px', borderRadius: 'var(--r-sm)',
          }}>
            {task.steps}
          </span>
        </div>
        <MetaTag label="API Calls" value={String(task.steps)} />
        <MetaTag label="Status" value={task.status} color={statusColor} />
        {record && <MetaTag label="First start to finish" value={`${record.duration.toFixed(1)}s`} />}
        {record && record.attempts.length > 1 && (
          <MetaTag
            label="Attempts"
            value={`${record.attempts.length} (${failedAttemptsLabel(summarizeAttempts(record.attempts))})`}
          />
        )}
        <MetaTag label="Cost" value={`$${task.cost.toFixed(4)}`} color="var(--gold-300)" />
        <MetaTag label="Tool version" value="mini-swe-agent v2.2.8" />
      </div>

      {/* Task Description */}
      <div style={{
        background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--r-md)', padding: '14px 20px',
      }}>
        <SectionLabel>Task</SectionLabel>
        <div style={{
          fontSize: 13, color: 'var(--text-secondary)', fontWeight: 300,
          whiteSpace: 'pre-wrap', lineHeight: 1.5, maxHeight: 120, overflow: 'auto',
        }}>
          {task.payload}
        </div>
      </div>

      {/* Command Replay */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <SectionLabel>
          {isGeneric
            ? `Step replay: a generic sample, not the ${task.steps} steps of this task`
            : `Step replay: ${commands.length} of ${task.steps} steps, a selection`}
        </SectionLabel>
        {commands.map((cmd, i) => {
          const { step: stepNum, tool, command, output: result, returnCode, timestamp } = cmd

          return (
            <div
              key={i}
              style={{
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--r-md)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                  padding: '10px 16px', background: 'none',
                }}
              >
                {/* Step number */}
                <span style={{
                  fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
                  color: 'var(--rose-400)', minWidth: 28,
                }}>
                  #{stepNum}
                </span>

                {/* Tool badge */}
                <span style={{
                  fontSize: 10, fontWeight: 600,
                  padding: '2px 6px', borderRadius: 'var(--r-sm)',
                  background: 'var(--rose-glow)',
                  color: 'var(--rose-300)',
                }}>
                  {tool}
                </span>

                {/* Command text */}
                <span style={{
                  fontSize: 12, color: 'var(--text-secondary)',
                  flex: 1, minWidth: 0, overflowWrap: 'anywhere' as const,
                  fontFamily: 'var(--font-mono)',
                }}>
                  {command}
                </span>

                {/* Result indicator */}
                <span style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'flex-end',
                  gap: 2, flexShrink: 0,
                  fontFamily: 'var(--font-mono)', fontSize: 10,
                }}>
                  <span style={{
                    fontWeight: 600,
                    color: returnCode === 0 ? 'var(--emerald-400)' : 'var(--red-500)',
                  }}>
                    {tool === 'bash' ? `rc=${returnCode}` : returnCode === 0 ? 'ok' : 'failed'}
                  </span>
                  {timestamp !== null && (
                    <span style={{ color: 'var(--text-tertiary)' }}>{timestamp.toFixed(1)}s</span>
                  )}
                </span>
              </div>

              {/* Output (if present) */}
              {result && (
                <div style={{
                  padding: '8px 16px 10px',
                  borderTop: '1px solid var(--border-subtle)',
                }}>
                  <pre style={{
                    margin: 0, padding: '8px 10px', borderRadius: 'var(--r-sm)',
                    background: 'var(--bg-code)', border: '1px solid var(--border-subtle)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11, lineHeight: 1.5, color: 'var(--text-secondary)',
                    whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                    maxHeight: '120px', overflow: 'auto',
                  }}>
                    {result}
                  </pre>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════════
// MODE 2: LEARNING
// ═════════════════════════════════════════════════════════════════════════════════

function LearningPanel({ task }: { task: DemoTask | null }) {
  if (!task) {
    return <EmptyState message="Select a trajectory to view learning data" />
  }

  if (task.trajectoryLearning) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Matched Pattern Box */}
        <div style={{
          background: 'var(--bg-surface)',
          border: '1px solid rgba(168, 85, 247, 0.25)',
          borderLeft: '3px solid rgba(168, 85, 247, 0.7)',
          borderRadius: 'var(--r-md)', padding: '18px 22px',
        }}>
          <SectionLabel>Sample matched pattern</SectionLabel>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
            {/* Pattern Name */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
              <span style={{
                fontSize: 14, fontWeight: 400, color: 'var(--text-primary)',
              }}>
                Export Service — CSV Streaming + PDF Snapshot
              </span>
              <span style={{
                fontSize: 10, fontWeight: 600, padding: '2px 8px',
                borderRadius: 'var(--r-sm)',
                background: 'rgba(168, 85, 247, 0.12)',
                color: 'var(--violet-400)',
              }}>
                92% confidence
              </span>
            </div>

            {/* Details grid */}
            <div style={{
              display: 'grid', gridTemplateColumns: '1fr 1fr',
              gap: 10, marginTop: 4,
            }}>
              <div>
                <div style={{
                  fontSize: 9, fontWeight: 600, color: 'var(--text-dim)',
                  textTransform: 'uppercase' as const, letterSpacing: '0.8px', marginBottom: 4,
                }}>
                  Source
                </div>
                <div style={{
                  fontSize: 12, fontWeight: 300, color: 'var(--text-secondary)',
                  fontFamily: 'var(--font-mono)',
                }}>
                  Sprint 7
                </div>
              </div>
              <div>
                <div style={{
                  fontSize: 9, fontWeight: 600, color: 'var(--text-dim)',
                  textTransform: 'uppercase' as const, letterSpacing: '0.8px', marginBottom: 4,
                }}>
                  Pattern Name
                </div>
                <div style={{
                  fontSize: 12, fontWeight: 300, color: 'var(--text-secondary)',
                  fontFamily: 'var(--font-mono)',
                }}>
                  export-service-streaming
                </div>
              </div>
            </div>

            {/* Description */}
            <div style={{ marginTop: 4 }}>
              <div style={{
                fontSize: 9, fontWeight: 600, color: 'var(--text-dim)',
                textTransform: 'uppercase' as const, letterSpacing: '0.8px', marginBottom: 4,
              }}>
                Description
              </div>
              <div style={{
                fontSize: 12, fontWeight: 300, color: 'var(--text-secondary)', lineHeight: 1.6,
              }}>
                Prior trajectory from Sprint 7 demonstrated that CSV exports exceeding 50k rows
                benefit from ReadableStream-based streaming instead of buffered responses.
                PDF generation via Puppeteer dashboard snapshots was 3x faster than DOM-to-PDF
                conversion. These patterns were applied to enrich the task context before execution,
                with an illustrative baseline of 22 steps and $0.31 for comparison.
              </div>
            </div>
          </div>
        </div>

        {/* Enrichment summary */}
        <div style={{
          background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--r-md)', padding: '14px 20px',
        }}>
          <SectionLabel>Context Enrichment Applied</SectionLabel>
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', marginTop: 8 }}>
            <MetaTag label="Trajectories Matched" value="3" />
            <MetaTag label="Recorded Steps" value={String(task.steps)} color="var(--emerald-400)" />
            <MetaTag label="Recorded Cost" value={`$${task.cost.toFixed(2)}`} color="var(--gold-300)" />
            <MetaTag label="Pattern Confidence" value="92%" color="var(--violet-400)" />
          </div>
        </div>
      </div>
    )
  }

  // Non-learning task
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      height: '100%', gap: 8,
    }}>
      <div style={{ color: 'var(--text-tertiary)', fontSize: 14 }}>
        No learning patterns applied to this task
      </div>
      <div style={{ color: 'var(--text-dim)', fontSize: 12, fontWeight: 300 }}>
        Tasks with trajectory learning enabled show matched patterns and context enrichment data here.
      </div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════════
// MODE 3: AUDIT
// ═════════════════════════════════════════════════════════════════════════════════

function AuditPanel({ task, attempts }: { task: DemoTask | null; attempts: DemoAttempt[] }) {
  if (!task) {
    return <EmptyState message="Select a trajectory to audit" />
  }

  const tokenCount = task.steps * 1200
  const record = taskRecord(attempts, task.id)
  const retryRows = record && record.attempts.length > 1
    ? [
        ...record.attempts.map(a => ({
          label: `Attempt ${a.attempt} only`,
          value: describeAttempt(a),
          color: a.outcome === 'failed' ? 'var(--red-500)' : 'var(--text-primary)',
        })),
        { label: 'Retry gap', value: `${record.retryGap.toFixed(1)}s`, color: 'var(--text-primary)' },
      ]
    : []

  const auditRows: { label: string; value: string; color: string }[] = [
    { label: 'Model Used', value: task.model || 'worker-standard', color: 'var(--text-primary)' },
    { label: 'Token Count', value: tokenCount.toLocaleString(), color: 'var(--text-primary)' },
    { label: 'Total Cost, all attempts', value: `$${task.cost.toFixed(4)}`, color: 'var(--gold-300)' },
    {
      label: 'Duration, first start to finish',
      value: record ? `${record.duration.toFixed(1)}s` : '--',
      color: 'var(--text-primary)',
    },
    ...retryRows,
    { label: 'Safety Check', value: 'Passed', color: 'var(--emerald-400)' },
    { label: 'Scope Compliance', value: 'Within bounds', color: 'var(--emerald-400)' },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>

      {/* Audit header metadata */}
      <div style={{
        background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--r-md)', padding: '14px 20px',
        display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap',
      }}>
        <MetaTag label="Model" value={task.model || 'worker-standard'} />
        <MetaTag label="Steps" value={String(task.steps)} />
        <MetaTag label="API Calls" value={String(task.steps)} />
        <MetaTag label="Cost" value={`$${task.cost.toFixed(4)}`} color="var(--gold-300)" />
        <MetaTag
          label="Status"
          value={task.status}
          color={task.status === 'done' ? 'var(--emerald-400)' : 'var(--amber-500)'}
        />
        <MetaTag label="Tool version" value="mini-swe-agent v2.2.8" />
      </div>

      {/* Audit Table */}
      <div style={{
        background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--r-md)', padding: '14px 20px',
      }}>
        <SectionLabel>Audit Details</SectionLabel>

        {/* Header row */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)',
          padding: '8px 0', borderBottom: '1px solid var(--border-subtle)',
          fontSize: 9, fontWeight: 600, color: 'var(--text-dim)',
          textTransform: 'uppercase' as const, letterSpacing: '0.8px',
        }}>
          <span>Property</span>
          <span>Value</span>
        </div>

        {/* Data rows */}
        {auditRows.map((row, i) => (
          <div key={i} style={{
            display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)',
            padding: '10px 0',
            borderBottom: i < auditRows.length - 1 ? '1px solid var(--border-subtle)' : 'none',
            fontSize: 12, fontWeight: 300,
          }}>
            <span style={{ color: 'var(--text-muted)' }}>{row.label}</span>
            <span style={{
              fontFamily: 'var(--font-mono)', color: row.color, fontWeight: 500,
            }}>
              {row.value}
              {/* Add badge for safety/compliance rows */}
              {(row.label === 'Safety Check' || row.label === 'Scope Compliance') && (
                <span style={{
                  marginLeft: 8,
                  fontSize: 9, fontWeight: 600,
                  padding: '1px 6px', borderRadius: 'var(--r-sm)',
                  background: 'rgba(16, 185, 129, 0.1)',
                  color: 'var(--emerald-400)',
                }}>
                  OK
                </span>
              )}
            </span>
          </div>
        ))}
      </div>

      {/* Escalation note if applicable */}
      {task.escalated && (
        <div style={{
          background: 'rgba(244, 63, 94, 0.04)',
          border: '1px solid rgba(244, 63, 94, 0.12)',
          borderRadius: 'var(--r-md)', padding: '14px 20px',
        }}>
          <SectionLabel>Escalation Record</SectionLabel>
          <div style={{
            fontSize: 12, fontWeight: 300, color: 'var(--text-secondary)', lineHeight: 1.6, marginTop: 4,
          }}>
            This task was escalated from {task.escalatedFrom || 'the original agent'} to {task.agent || 'the next agent'} after
            the initial agent failed. The escalation is recorded in the trajectory for future
            learning pattern matching.
          </div>
        </div>
      )}
    </div>
  )
}

// ── Shared Utility ──────────────────────────────────────────────────────────────

function EmptyState({ message }: { message: string }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      height: '100%', color: 'var(--text-tertiary)', fontSize: 14,
    }}>
      {message}
    </div>
  )
}
