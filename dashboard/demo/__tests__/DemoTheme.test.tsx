import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DemoSidebar } from '../components/DemoSidebar'
import { WritingPage } from '../views/WritingPage'
import html from '../../index.html?raw'
import article from '../../public/writing.html?raw'
import { readSource } from './source'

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

function runHeadThemeBootstrap(page = html) {
  const bootstrap = page.match(/<script>([\s\S]*?)<\/script>/)?.[1]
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

  // The deployment serves public/writing.html; the React route is its fallback.
  it.each([
    ['article', article, '/writing'],
    ['fallback', html, '/writing'],
    ['fallback', html, '/writing/'],
  ])('opens the Writing %s the way the visitor left the demo', (_name, page, path) => {
    installColorScheme('dark')
    window.history.replaceState({}, '', path)

    localStorage.setItem('justai-demo-theme', 'light')
    runHeadThemeBootstrap(page)
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')

    localStorage.setItem('justai-demo-theme', 'dark')
    runHeadThemeBootstrap(page)
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')

    // No choice made: the device decides, as it does for the demo
    localStorage.clear()
    installColorScheme('light')
    runHeadThemeBootstrap(page)
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })

  it.each([['article', article], ['fallback', readSource('demo/styles/writing.css')]])('gives the Writing %s a light palette', (_name, styles) => {
    const light = styles.match(/\[data-theme="light"\][^{]*\{([^}]*)\}/)?.[1]
    for (const token of ['--rose-400', '--gold-300', '--emerald-400']) expect(light).toContain(`${token}:`)
  })
})

describe('demo wording', () => {
  it('writes the name JustAI wherever a visitor reads it', () => {
    const { container } = renderSidebar()
    expect(screen.getByText('JustAI')).toBeInTheDocument()
    for (const text of [container.textContent, html, article]) {
      expect(text).toContain('JustAI')
      expect(text).not.toMatch(/JustAi|JUSTAI/)
    }
  })

  it('tells the same note in the Writing article and its fallback', () => {
    const served = new DOMParser().parseFromString(article, 'text/html').querySelector('article')!
    const { container } = render(<WritingPage />)
    const words = (el: Element) => [...el.querySelectorAll('p, h1, h2')].map(p => p.textContent)
    expect(words(container.querySelector('article')!)).toEqual(words(served))
    expect(words(served)[0]).toBe('Field note - May 1, 2026 · reviewed December 2026')
    expect(container.querySelector('.writing-brand')).toHaveTextContent('JustAI')
  })
})
