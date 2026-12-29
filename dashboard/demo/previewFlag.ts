/**
 * Build-time switch for the preview-only planning pause.
 *
 * On for Vercel preview builds, or locally with JUSTAI_PLAN_PAUSE=1.
 * Always off for production deployments, even if the opt-in is set.
 */
export function previewPauseEnabled(env: Record<string, string | undefined>): boolean {
  if (env.VERCEL_ENV === 'production') return false
  return env.VERCEL_ENV === 'preview' || env.JUSTAI_PLAN_PAUSE === '1'
}
