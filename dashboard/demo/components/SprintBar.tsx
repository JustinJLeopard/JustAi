/**
 * JustAi Demo — SprintBar
 *
 * Demo-only sprint control bar displayed above the main content area.
 * Shows sprint goal, progress, speed controls, and play/pause/replay.
 *
 * Uses the same Midnight Rose design tokens as the rest of the dashboard.
 */

import type { ReactNode } from 'react'
import type { SimulationState, SpeedMultiplier } from '../data/types'
import { SPRINT_GOAL } from '../data/sprint-timeline'

// ── Constants ───────────────────────────────────────────────────────────────

const SPEED_OPTIONS: SpeedMultiplier[] = [0.5, 1, 2]

// ── Props ───────────────────────────────────────────────────────────────────

export interface SprintBarProps {
  state: SimulationState
  onPlay: () => void
  onPause: () => void
  onSetSpeed: (s: SpeedMultiplier) => void
  onReplay: () => void
  leading?: ReactNode
  trailing?: ReactNode
}

// ── Component ───────────────────────────────────────────────────────────────

export function SprintBar({ state, onPlay, onPause, onSetSpeed, onReplay, leading, trailing }: SprintBarProps) {
  const { completedCount, paused, speed, phase } = state
  const isComplete = phase === 'complete'
  const isIdle = phase === 'idle'
  const isRunning = !paused && !isComplete && !isIdle
  const isWaiting = state.planPause.status === 'waiting' // preview builds only
  const taskCount = state.tasks.length
  const progress = taskCount ? completedCount / taskCount : 0

  // Accent color shifts to emerald when sprint is complete
  const accentColor = isComplete ? 'var(--emerald-400)' : 'var(--rose-400)'
  const accentBg = isComplete ? 'rgba(16,185,129,0.12)' : 'rgba(244,63,94,0.1)'
  const accentBorder = isComplete ? 'rgba(16,185,129,0.3)' : 'rgba(244,63,94,0.3)'
  const progressBarColor = isComplete ? '#10b981' : '#f43f5e'
  const progressBarGlow = isComplete
    ? '0 0 8px rgba(16,185,129,0.4)'
    : '0 0 8px rgba(244,63,94,0.3)'

  return (
    <div
      className="demo-sprint-bar"
    >
      {leading}

      {/* "Demo" badge */}
      <span
        style={{
          fontSize: 10,
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: 1.5,
          color: accentColor,
          background: accentBg,
          border: `1px solid ${accentBorder}`,
          padding: '2px 8px',
          borderRadius: 4,
          flexShrink: 0,
          lineHeight: '16px',
        }}
      >
        Demo
      </span>

      {/* Sprint goal text */}
      <span
        className="demo-sprint-goal"
      >
        {SPRINT_GOAL}
      </span>

      {isWaiting && (
        <span
          role="status"
          style={{
            fontSize: 12,
            fontWeight: 500,
            color: 'var(--amber-500)',
            background: 'rgba(245,158,11,0.12)',
            border: '1px solid rgba(245,158,11,0.3)',
            padding: '4px 10px',
            borderRadius: 6,
            lineHeight: '16px',
          }}
        >
          Waiting for your yes
        </span>
      )}

      {/* Progress bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexShrink: 0,
        }}
      >
        <div
          className="demo-progress-track"
          style={{
            width: 120,
            height: 4,
            background: 'var(--bg-track)',
            borderRadius: 2,
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <div
            style={{
              width: `${progress * 100}%`,
              height: '100%',
              background: progressBarColor,
              borderRadius: 2,
              boxShadow: progress > 0 ? progressBarGlow : 'none',
              transition: 'width 0.3s ease-out, background 0.3s ease-out',
            }}
          />
        </div>

        {/* Task count */}
        <span
          style={{
            fontFamily: 'monospace',
            fontSize: 11,
            color: 'var(--text-tertiary)',
            letterSpacing: 0.5,
            flexShrink: 0,
          }}
        >
          {completedCount}/{taskCount}
        </span>
      </div>

      {/* Divider */}
      <div
        className="demo-sprint-divider"
        style={{
          width: 1,
          height: 20,
          background: 'var(--border-subtle)',
          flexShrink: 0,
        }}
      />

      {/* Speed controls */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          flexShrink: 0,
        }}
      >
        {SPEED_OPTIONS.map((s) => {
          const isActiveSpeed = speed === s
          return (
            <button
              key={s}
              onClick={() => onSetSpeed(s)}
              aria-label={`Set speed to ${s}x`}
              aria-pressed={isActiveSpeed}
              style={{
                fontSize: 11,
                fontFamily: 'monospace',
                fontWeight: isActiveSpeed ? 500 : 300,
                color: isActiveSpeed ? accentColor : 'var(--text-muted)',
                background: isActiveSpeed ? accentBg : 'transparent',
                border: isActiveSpeed ? `1px solid ${accentBorder}` : '1px solid transparent',
                borderRadius: 4,
                padding: '4px 6px',
                cursor: 'pointer',
                lineHeight: '16px',
                transition: 'all 0.15s',
              }}
            >
              {s}x
            </button>
          )
        })}
      </div>

      {/* Play / Pause / Replay button */}
      {isComplete ? (
        <button
          onClick={onReplay}
          aria-label="Replay simulation"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontSize: 11,
            fontWeight: 500,
            color: 'var(--emerald-400)',
            background: 'rgba(16,185,129,0.1)',
            border: '1px solid rgba(16,185,129,0.3)',
            borderRadius: 6,
            padding: '4px 10px',
            cursor: 'pointer',
            transition: 'all 0.15s',
            lineHeight: '16px',
          }}
        >
          <span aria-hidden style={{ fontSize: 12 }}>{'\u21BB'}</span>
          Replay
        </button>
      ) : (
        <button
          onClick={isRunning ? onPause : onPlay}
          aria-label={isRunning ? 'Pause simulation' : 'Play simulation'}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 28,
            height: 28,
            fontSize: 14,
            color: accentColor,
            background: accentBg,
            border: `1px solid ${accentBorder}`,
            borderRadius: 6,
            cursor: 'pointer',
            transition: 'all 0.15s',
            flexShrink: 0,
          }}
        >
          {isRunning ? '\u23F8' : '\u25B6'}
        </button>
      )}

      {trailing}
    </div>
  )
}
