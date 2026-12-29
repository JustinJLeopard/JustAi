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

export function startPlanPause(state: SimulationState, at: number): SimulationState {
  return {
    ...state,
    elapsed: at,
    planPause: { status: 'waiting', remainingMs: PLAN_PAUSE_MS },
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

/** Tick the real-time countdown without moving the simulation clock. */
export function stepPlanPause(state: SimulationState, tickMs: number): SimulationState | null {
  if (state.planPause.status !== 'waiting') return null
  const left = state.planPause.remainingMs - tickMs
  return {
    ...state,
    planPause: left > 0
      ? { status: 'waiting', remainingMs: left }
      : { status: 'done', remainingMs: 0 },
  }
}
