import { act, render, renderHook, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { useSimulation } from '../hooks/useSimulation'
import { DemoRunHistory } from '../views/DemoRunHistory'

it('keeps the first event timestamps distinct and consistent with elapsed time', () => {
  vi.useFakeTimers()
  try {
    const { result } = renderHook(() => useSimulation())
    act(() => { vi.advanceTimersByTime(850) })
    render(<DemoRunHistory state={result.current.state} />)

    const log = within(screen.getByRole('region', { name: 'Event Log' }))
    const times = log.getAllByText(/^\d+\.\ds$/).map(el => el.textContent)
    expect(times).toEqual(['0.7s', '0.6s', '0.3s', '0.0s'])
    expect(screen.getByText('0.8s')).toBeVisible()
  } finally {
    vi.useRealTimers()
  }
})
