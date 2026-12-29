import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DemoSidebar } from '../components/DemoSidebar'
import html from '../../index.html?raw'

function installColorScheme(initial: 'dark' | 'light') {
  let matches = initial === 'light'
  const listeners = new Set<(event: MediaQueryListEvent) => void>()
  const query = {
    get matches() { return matches },
    media: '(prefers-color-scheme: light)',
    onchange: null,
    addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => listeners.delete(listener),
    addListener: (listener: (event: MediaQueryListEvent) => void) => listeners.add(listener),
    removeListener: (listener: (event: MediaQueryListEvent) => void) => listeners.delete(listener),
    dispatchEvent: () => true,
  } as unknown as MediaQueryList

  vi.stubGlobal('matchMedia', vi.fn(() => query))
  return (next: 'dark' | 'light') => {
    matches = next === 'light'
    const event = { matches, media: query.media } as MediaQueryListEvent
    act(() => listeners.forEach((listener) => listener(event)))
  }
}

const renderSidebar = () => render(
  <DemoSidebar activeView="mission-control" onNavigate={() => {}} />,
)

function runHeadThemeBootstrap() {
  const bootstrap = html.match(/<script>([\s\S]*?)<\/script>/)?.[1]
  expect(bootstrap).toBeTruthy()
  new Function(bootstrap!)()
}

describe('demo theme preference', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    window.history.replaceState({}, '', '/')
  })

  it('uses the device scheme without saving an automatic choice', () => {
    installColorScheme('light')

    runHeadThemeBootstrap()
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')

    renderSidebar()

    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    expect(localStorage.getItem('justai-demo-theme')).toBeNull()
    expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeInTheDocument()
  })

  it('follows device changes until the visitor chooses the toggle', () => {
    const setScheme = installColorScheme('dark')

    renderSidebar()
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()

    setScheme('light')
    expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeInTheDocument()
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')

    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(localStorage.getItem('justai-demo-theme')).toBe('dark')

    setScheme('light')
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })

  it('ignores the legacy key because prior automatic choices were stored there too', () => {
    localStorage.setItem('justai-theme', 'light')
    installColorScheme('dark')

    renderSidebar()

    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })

  it('restores an explicit demo choice', () => {
    localStorage.setItem('justai-demo-theme', 'light')
    installColorScheme('dark')

    runHeadThemeBootstrap()
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')

    renderSidebar()

    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeInTheDocument()
  })

  it('uses the device scheme before rendering when storage is unavailable', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Storage is blocked')
    })
    installColorScheme('light')

    runHeadThemeBootstrap()
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')

    renderSidebar()
    expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeInTheDocument()
    getItem.mockRestore()
  })

  it.each(['/writing', '/writing/'])('keeps the %s fallback in its original dark theme', (path) => {
    localStorage.setItem('justai-demo-theme', 'light')
    installColorScheme('light')
    window.history.replaceState({}, '', path)

    runHeadThemeBootstrap()

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })
})
