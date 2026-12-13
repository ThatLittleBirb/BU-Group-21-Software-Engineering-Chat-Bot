import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App.jsx'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('SettingsPage', () => {
  it('navigates from chat to settings and persists the selected font size', async () => {
    sessionStorage.setItem('chat.conversationId', 'stored-id')
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            conversationId: 'stored-id',
            nodeId: 'welcome',
            quickReplies: [],
            messages: [],
          }),
      })
    )
    const user = userEvent.setup()

    const { unmount } = render(
      <MemoryRouter initialEntries={['/chat']}>
        <App />
      </MemoryRouter>
    )

    await user.click(await screen.findByRole('button', { name: 'Settings' }))

    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Regular' })).toBeChecked()
    expect(document.querySelector('.app-shell')).toHaveAttribute(
      'data-font-size',
      'regular'
    )
    await user.click(screen.getByRole('radio', { name: 'Extra large' }))

    expect(localStorage.getItem('app.fontSize')).toBe('extra-large')
    expect(document.querySelector('.app-shell')).toHaveAttribute(
      'data-font-size',
      'extra-large'
    )
    unmount()
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <App />
      </MemoryRouter>
    )

    expect(screen.getByRole('radio', { name: 'Extra large' })).toBeChecked()
  })

  it('persists the dyslexia-friendly font setting', async () => {
    const user = userEvent.setup()

    const { unmount } = render(
      <MemoryRouter initialEntries={['/settings']}>
        <App />
      </MemoryRouter>
    )

    const toggle = screen.getByRole('checkbox', { name: 'Dyslexia-friendly font' })
    expect(toggle).not.toBeChecked()
    expect(document.querySelector('.app-shell')).toHaveAttribute(
      'data-dyslexia-font',
      'false'
    )

    await user.click(toggle)

    expect(toggle).toBeChecked()
    expect(localStorage.getItem('app.dyslexiaFont')).toBe('true')
    expect(document.querySelector('.app-shell')).toHaveAttribute(
      'data-dyslexia-font',
      'true'
    )

    unmount()
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <App />
      </MemoryRouter>
    )

    expect(
      screen.getByRole('checkbox', { name: 'Dyslexia-friendly font' })
    ).toBeChecked()
  })
})
