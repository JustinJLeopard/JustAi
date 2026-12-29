/**
 * JustAi Demo — preview-only planning pause
 *
 * Holds scripted time just before planning hands over to execution, then
 * resumes by itself. It is display only: nothing is approved or sent.
 * The normal script never contains this pause.
 */

import type { SimulationState } from '../data/types'

// Replaced by Vite (see vite.config.ts). Missing means off.
declare const __JUSTAI_PLAN_PAUSE__: boolean | undefined

export const PLAN_PAUSE_ENABLED: boolean =
  typeof __JUSTAI_PLAN_PAUSE__ !== 'undefined' && __JUSTAI_PLAN_PAUSE__ === true

/** Real milliseconds, independent of the playback speed. */
export const PLAN_PAUSE_MS = 3000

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
        detail: 'Waiting for your yes: plan ready (preview pause, resumes on its own)',
      },
    ],
  }
}

/** Hold simulated time until the monotonic deadline. */
export function stepPlanPause(state: SimulationState, now: number): SimulationState | null {
  const wait = state.planPause
  if (wait.status !== 'waiting') return null
  if (wait.resumeAt === null || now < wait.resumeAt) return state
  return { ...state, planPause: { status: 'done' } }
}

export function setPlaybackPaused(state: SimulationState, paused: boolean, now: number): SimulationState {
  if (paused === state.paused) return state
  const wait = state.planPause
  if (wait.status !== 'waiting') return { ...state, paused }
  const remainingMs = wait.resumeAt === null ? wait.remainingMs : Math.max(0, wait.resumeAt - now)
  const resumeAt = paused ? null : now + remainingMs
  return { ...state, paused, planPause: { ...wait, resumeAt, remainingMs } }
}
