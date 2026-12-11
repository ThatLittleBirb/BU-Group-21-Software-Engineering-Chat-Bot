import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BlackbeardMascot from '../../src/BlackbeardMascot.jsx'
import {
  CLOSED_DURATION_MS,
  HALF_OPEN_DURATION_MS,
  MIN_BLINK_INTERVAL_MS,
} from '../../src/chatbox/utils/blackbeardBlink.js'

describe('BlackbeardMascot', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('renders eyes_open by default and cycles through a fast blink', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)

    const { container } = render(<BlackbeardMascot />)
    const img = container.querySelector('img')

    expect(img).not.toBeNull()
    expect(img.getAttribute('src')).toContain('eyes_open.png')

    act(() => {
      vi.advanceTimersByTime(MIN_BLINK_INTERVAL_MS)
    })
    expect(img.getAttribute('src')).toContain('eyes_half_open.png')

    act(() => {
      vi.advanceTimersByTime(HALF_OPEN_DURATION_MS)
    })
    expect(img.getAttribute('src')).toContain('eyes_closed.png')

    act(() => {
      vi.advanceTimersByTime(CLOSED_DURATION_MS)
    })
    expect(img.getAttribute('src')).toContain('eyes_half_open.png')

    act(() => {
      vi.advanceTimersByTime(HALF_OPEN_DURATION_MS)
    })
    expect(img.getAttribute('src')).toContain('eyes_open.png')
  })
})
