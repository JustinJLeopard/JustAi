/**
 * JustAi Demo — planning pause
 *
 * Holds scripted time between planning and execution. The visitor can
 * advance the sample, which also continues when its countdown expires.
 */

import type { PlanPauseClock, SimulationState } from '../data/types'

// Replaced by Vite (see vite.config.ts). Missing means off.
declare const __JUSTAI_PLAN_PAUSE__: boolean | undefined

export const PLAN_PAUSE_ENABLED: boolean =
  typeof __JUSTAI_PLAN_PAUSE__ !== 'undefined' && __JUSTAI_PLAN_PAUSE__ === true

/** Real milliseconds, independent of the playback speed. */
export const PLAN_PAUSE_MS = 6000
const PLAN_INTRO_MS = 1400 // Planning takes 0.6 s at 1×; show the prompt around 2 s.

export const PLAN_PAUSE_OUTCOME = {
  visitor: 'You said yes.',
  timeout: 'Nobody clicked, so the demo goes on. In a real run, steps that need your approval wait for your yes.',
} as const

/** The line beside “Yes, go”: true while counting, while the plan is open and while paused. */
export function planPauseHint({ paused, planPause }: SimulationState): string {
  if (paused) return 'The demo is paused. “Yes, go” starts it again.'
  return planPause.status === 'waiting' && planPause.reading
    ? 'Countdown paused while the plan is open.'
    : 'The demo goes on if you don’t click.'
}

export function startPlanPause(state: SimulationState, at: number, now: number): SimulationState {
  return {
    ...state,
    elapsed: at,
    planPause: { status: 'intro', resumeAt: now + PLAN_INTRO_MS, remainingMs: PLAN_INTRO_MS },
  }
}

function showPlanPrompt(state: SimulationState, now: number): SimulationState {
  return {
    ...state,
    planPause: {
      status: 'waiting', reading: false, startedAt: now,
      resumeAt: now + PLAN_PAUSE_MS, remainingMs: PLAN_PAUSE_MS,
    },
    events: [
      ...state.events,
      {
        time: state.elapsed,
        type: 'pipeline',
        detail: 'Waiting for your yes: plan ready. The demo goes on by itself.',
      },
    ],
  }
}

function timeLeft(clock: PlanPauseClock, now: number): number {
  return clock.resumeAt === null ? clock.remainingMs : Math.max(0, clock.resumeAt - now)
}

/** Only a running countdown can run out, never one that is held. */
function ranOut(clock: PlanPauseClock, now: number): boolean {
  return clock.resumeAt !== null && now >= clock.resumeAt
}

function setClockHeld(clock: PlanPauseClock, held: boolean, now: number): PlanPauseClock {
  const remainingMs = timeLeft(clock, now)
  return { remainingMs, resumeAt: held ? null : now + remainingMs }
}

/** Ends the wait. A yes also starts a paused demo again: that is what “go” asks for. */
export function finishPlanPause(state: SimulationState, now: number): SimulationState {
  const wait = state.planPause
  if (wait.status !== 'waiting') return state
  const response = ranOut(wait, now) ? 'timeout' : 'visitor'
  const waited = ((now - wait.startedAt) / 1000).toFixed(1)
  return {
    ...state,
    paused: false,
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
  if (wait.status !== 'intro' && wait.status !== 'waiting') return null
  if (!ranOut(wait, now)) return state
  return wait.status === 'intro' ? showPlanPrompt(state, now) : finishPlanPause(state, now)
}

export function setPlaybackPaused(state: SimulationState, paused: boolean, now: number): SimulationState {
  if (paused === state.paused) return state
  const wait = state.planPause
  if (wait.status !== 'intro' && wait.status !== 'waiting') return { ...state, paused }
  const held = paused || (wait.status === 'waiting' && wait.reading)
  return { ...state, paused, planPause: { ...wait, ...setClockHeld(wait, held, now) } }
}

export function setPlanReading(state: SimulationState, reading: boolean, now: number): SimulationState {
  const wait = state.planPause
  if (wait.status !== 'waiting' || wait.reading === reading) return state
  if (ranOut(wait, now)) return finishPlanPause(state, now)
  return { ...state, planPause: { ...wait, reading, ...setClockHeld(wait, reading || state.paused, now) } }
}
