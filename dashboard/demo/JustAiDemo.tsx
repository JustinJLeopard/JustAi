/**
 * JustAi Demo — Top-Level Component
 *
 * Wires together the sidebar, sprint bar, simulation engine, and view routing.
 * This is the root of the self-contained interactive demo — no network calls,
 * no backend dependencies. Everything runs from the simulation state machine.
 *
 * Layout: CSS Grid
 *   - Top row (full width): SprintBar with simulation controls
 *   - Left column: DemoSidebar with nav + badge counts
 *   - Main area: active view component with fadeIn on view change
 */

import { useState, useMemo, useRef } from 'react'

import type { DemoView } from './data/types'
import { useSimulation } from './hooks/useSimulation'
import { DemoSidebar, NAV_ITEMS } from './components/DemoSidebar'
import { SprintBar } from './components/SprintBar'

import { DemoMissionControl } from './views/DemoMissionControl'
import { DemoTaskBoard } from './views/DemoTaskBoard'
import { DemoRunHistory } from './views/DemoRunHistory'
import { DemoTrajectories } from './views/DemoTrajectories'
import { DemoMemory } from './views/DemoMemory'
import { DemoObservability } from './views/DemoObservability'
import { DemoAgents } from './views/DemoAgents'
import { WritingPage } from './views/WritingPage'

import './styles/demo-theme.css'

// ── Component ───────────────────────────────────────────────────────────────

export default function JustAiDemo() {
  if (window.location.pathname.replace(/\/$/, '') === '/writing') {
    return <WritingPage />
  }

  const { state, controls } = useSimulation()
  const [activeView, setActiveView] = useState<DemoView>('mission-control')
  const [navOpen, setNavOpen] = useState(false) // only visible below 768px
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const mainRef = useRef<HTMLElement>(null)
  const activeItem = NAV_ITEMS.find(item => item.view === activeView) ?? NAV_ITEMS[0]

  function closeNav() {
    if (!navOpen) return
    setNavOpen(false)
    menuButtonRef.current?.focus()
  }

  function chooseView(view: DemoView) {
    if (view !== 'mission-control') controls.readPlan(false)
    setActiveView(view)
    closeNav()
  }

  function replay() {
    controls.replay()
    mainRef.current?.scrollTo({ top: 0 })
    mainRef.current?.focus({ preventScroll: true })
  }

  // ── Badge counts derived from simulation state ──────────────────────────

  const counts = useMemo(() => {
    const activeTasks = state.tasks.filter(
      t => t.status === 'claimed' || t.status === 'in_progress',
    ).length
    const activeAgents = state.agents.filter(a => a.status === 'active').length

    const result: Partial<Record<DemoView, number>> = {}
    if (activeTasks > 0) result['task-board'] = activeTasks
    if (activeAgents > 0) result['agents'] = activeAgents
    return result
  }, [state.tasks, state.agents])

  // ── View routing ────────────────────────────────────────────────────────

  function renderView() {
    switch (activeView) {
      case 'mission-control':
        return <DemoMissionControl state={state} onNavigate={chooseView}
          onNewRun={replay} onApprovePlan={controls.approvePlan} onReadPlan={controls.readPlan} />
      case 'task-board':
        return <DemoTaskBoard state={state} />
      case 'pipeline':
        return <DemoRunHistory state={state} />
      case 'trajectory':
        return <DemoTrajectories state={state} />
      case 'memory':
        return <DemoMemory state={state} />
      case 'metrics':
        return <DemoObservability state={state} />
      case 'agents':
        return <DemoAgents state={state} />
      default:
        return <DemoMissionControl state={state} onNavigate={chooseView}
          onNewRun={replay} onApprovePlan={controls.approvePlan} onReadPlan={controls.readPlan} />
    }
  }

  return (
    <div
      className="demo-shell"
      onKeyDown={e => { if (e.key === 'Escape') closeNav() }}
    >
      {/* Top row: SprintBar spans full width and grows when its controls wrap */}
      <SprintBar
        leading={
          <button
            ref={menuButtonRef}
            type="button"
            className="demo-menu-button"
            aria-label={`Navigation, ${activeItem.label}`}
            aria-expanded={navOpen}
            aria-controls="demo-navigation"
            onClick={() => setNavOpen(open => !open)}
          >
            <span aria-hidden>{activeItem.icon}</span>
            {activeItem.label}
            <span aria-hidden>{navOpen ? '▴' : '▾'}</span>
          </button>
        }
        trailing={<>
          <a className="demo-writing-link" href="/writing">Writing</a>
          {activeView !== 'mission-control' && (
            <div className="demo-plan-approval demo-plan-shortcut">
              <span role="status">{state.planPause.status === 'waiting' ? 'Waiting for your yes' : ''}</span>
              {state.planPause.status === 'waiting' && (
                <button type="button" onClick={() => {
                  chooseView('mission-control')
                  requestAnimationFrame(() => mainRef.current?.focus())
                }}>View sample plan</button>
              )}
            </div>
          )}
        </>}
        state={state}
        onPlay={controls.play}
        onPause={controls.pause}
        onSetSpeed={controls.setSpeed}
        onReplay={activeView === 'mission-control' ? undefined : replay}
      />

      {/* Left column: Sidebar */}
      <DemoSidebar
        activeView={activeView}
        onNavigate={chooseView}
        counts={counts}
        open={navOpen}
      />

      {/* Main area: active view with fadeIn animation on view change */}
      <main
        ref={mainRef}
        key={activeView}
        className="demo-main"
        aria-label={activeItem.label}
        tabIndex={0}
      >
        {renderView()}
      </main>

      {/* fadeIn keyframes */}
      <style>{`
        @keyframes demoFadeIn {
          from { opacity: 0; transform: translateY(6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  )
}
