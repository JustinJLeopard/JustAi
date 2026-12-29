/**
 * Build-time switch for the demo's planning pause.
 *
 * On for Vercel deployments, or locally with JUSTAI_PLAN_PAUSE=1.
 */
export function planPauseEnabled(env: Record<string, string | undefined>): boolean {
  return env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview' || env.JUSTAI_PLAN_PAUSE === '1'
}
