/**
 * JustAi Demo — planning pause
 *
 * Holds scripted time between planning and execution. The visitor can
 * advance the sample, which also continues when its countdown expires.
 */

import type { SimulationState } from '../data/types'

// Replaced by Vite (see vite.config.ts). Missing means off.
declare const __JUSTAI_PLAN_PAUSE__: boolean | undefined

export const PLAN_PAUSE_ENABLED: boolean =
  typeof __JUSTAI_PLAN_PAUSE__ !== 'undefined' && __JUSTAI_PLAN_PAUSE__ === true

/** Real milliseconds, independent of the playback speed. */
export const PLAN_PAUSE_MS = 6000

export const PLAN_PAUSE_OUTCOME = {
  visitor: 'You said yes.',
  timeout: 'Nobody clicked, so the demo goes on. In a real run, steps that need your approval wait for your yes.',
} as const

export function startPlanPause(state: SimulationState, at: number, now: number): SimulationState {
  return {
    ...state,
    elapsed: at,
    planPause: { status: 'waiting', resumeAt: now + PLAN_PAUSE_MS, remainingMs: PLAN_PAUSE_MS },
    events: [
      ...state.events,
      {
        time: at,
        type: 'pipeline',
        detail: 'Waiting for your yes: plan ready. The demo goes on by itself.',
      },
    ],
  }
}

export function finishPlanPause(state: SimulationState, now: number): SimulationState {
  const wait = state.planPause
  if (wait.status !== 'waiting') return state
  const remainingMs = wait.resumeAt === null ? wait.remainingMs : Math.max(0, wait.resumeAt - now)
  const response = remainingMs === 0 ? 'timeout' : 'visitor'
  const waited = ((PLAN_PAUSE_MS - remainingMs) / 1000).toFixed(1)
  return {
    ...state,
    planPause: { status: 'done', response },
    events: [...state.events, {
      time: state.elapsed,
      type: 'pipeline',
      detail: `${PLAN_PAUSE_OUTCOME[response]} (Waited ${waited} s.)`,
    }],
  }
}

/** Hold simulated time until the monotonic deadline. */
export function stepPlanPause(state: SimulationState, now: number): SimulationState | null {
  const wait = state.planPause
  if (wait.status !== 'waiting') return null
  if (wait.resumeAt === null || now < wait.resumeAt) return state
  return finishPlanPause(state, now)
}

export function setPlaybackPaused(state: SimulationState, paused: boolean, now: number): SimulationState {
  if (paused === state.paused) return state
  const wait = state.planPause
  if (wait.status !== 'waiting') return { ...state, paused }
  const remainingMs = wait.resumeAt === null ? wait.remainingMs : Math.max(0, wait.resumeAt - now)
  const resumeAt = paused ? null : now + remainingMs
  return { ...state, paused, planPause: { ...wait, resumeAt, remainingMs } }
}
