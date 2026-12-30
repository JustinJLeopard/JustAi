import { vi } from 'vitest'

// Vitest blanks imported stylesheets and Vite refuses files outside the dashboard,
// so tests that check the source itself read it from disk.
const { readFileSync } = await vi.importActual<{
  readFileSync(path: string, encoding: 'utf8'): string
}>('node:fs')

/** Path from the dashboard folder. */
export const readSource = (path: string) => readFileSync(path, 'utf8')
