import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ChatPage from '../../src/ChatPage.jsx'
import getRandomTypingDelayMs from '../../src/chatbox/utils/typingDelay.js'

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  }
}

function backendMessage(author, text, processingId = '1', effects = []) {
  return {
    author,
    timestamp: { at: '2026-12-07T12:00:00.000Z', processing_id: processingId },
    message_content: {
      text,
      attachments: [],
      effects,
      locationDiscover: '',
    },
  }
}

const welcomeReply = { label: 'Tell me about your ship.', target: 'ask_ship' }

beforeEach(() => {
  sessionStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('ChatPage', () => {
  it('chooses a typing delay between 500 ms and 2.5 seconds, inclusive', () => {
    const random = vi
      .spyOn(Math, 'random')
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.5)
      .mockReturnValueOnce(0.9999999)

    expect(getRandomTypingDelayMs()).toBe(500)
    expect(getRandomTypingDelayMs()).toBe(1500)
    expect(getRandomTypingDelayMs()).toBe(2500)
    random.mockRestore()
  })

  it('loads history, sends text and quick replies, and updates the transcript', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          conversationId: 'stored-id',
          nodeId: 'welcome',
          quickReplies: [welcomeReply],
          messages: [backendMessage('bot', 'Welcome aboard')],
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          conversationId: 'stored-id',
          nodeId: 'welcome',
          quickReplies: [welcomeReply],
          messages: [
            backendMessage('client', 'Hello', '1'),
            backendMessage('bot', 'Ahoy!', '1'),
          ],
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          conversationId: 'stored-id',
          nodeId: 'ask_ship',
          quickReplies: [],
          messages: [
            backendMessage('client', welcomeReply.label, '2'),
            backendMessage('bot', 'We sailed her home.', '2'),
          ],
        })
      )
    vi.stubGlobal('fetch', fetch)
    sessionStorage.setItem('chat.conversationId', 'stored-id')
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const user = userEvent.setup()

    render(<ChatPage />)

    expect(await screen.findByText('Welcome aboard')).toBeInTheDocument()
    const input = screen.getByLabelText('Message input')
    await user.type(input, 'Hello')
    await user.click(screen.getByRole('button', { name: 'Send' }))

    expect(await screen.findByText('Ahoy!', {}, { timeout: 2000 })).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(3)

    await user.click(screen.getByRole('button', { name: welcomeReply.label }))
    expect(
      await screen.findByText('We sailed her home.', {}, { timeout: 2000 })
    ).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(5)

    expect(fetch.mock.calls[1][0]).toBe('/api/sendmessage')
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
      conversationId: 'stored-id',
      message: 'Hello',
    })
    expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({
      conversationId: 'stored-id',
      message: welcomeReply.label,
      targetNode: welcomeReply.target,
    })
  })

  it('burns the scroll, clears server history, and then resets local messages and quick replies', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          conversationId: 'stored-id',
          nodeId: 'welcome',
          quickReplies: [welcomeReply],
          messages: [backendMessage('bot', 'Existing history')],
        })
      )
      .mockResolvedValueOnce(jsonResponse({ conversationId: 'stored-id', cleared: true }))
      .mockResolvedValueOnce(
        jsonResponse({
          conversationId: 'stored-id',
          nodeId: 'welcome',
          quickReplies: [welcomeReply],
          messages: [backendMessage('bot', 'Fresh greeting')],
        })
      )
    vi.stubGlobal('fetch', fetch)
    sessionStorage.setItem('chat.conversationId', 'stored-id')
    const user = userEvent.setup()

    const { container } = render(<ChatPage />)
    expect(await screen.findByText('Existing history')).toBeInTheDocument()
    const pageEl = container.querySelector('.chat-page')
    await user.click(screen.getByRole('button', { name: 'Reset conversation' }))

    // Scroll catches fire and keeps old messages visible while burning down
    expect(pageEl).toHaveAttribute('data-reset-phase', 'burning')
    expect(container.querySelector('.chat-scroll-fire')).toBeInTheDocument()
    expect(screen.getByText('Existing history')).toBeInTheDocument()

    // Once burned down, old messages clear and the fresh conversation unfurls
    await waitFor(
      () => {
        expect(screen.queryByText('Existing history')).not.toBeInTheDocument()
      },
      { timeout: 3000 }
    )
    expect(await screen.findByText('Fresh greeting')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: welcomeReply.label })).toBeInTheDocument()
    expect(fetch.mock.calls[1]).toEqual([
      '/api/clearchat?conversationId=stored-id',
      { method: 'DELETE' },
    ])
    expect(fetch.mock.calls[2][0]).toBe('/api/getmessages?conversationId=stored-id')

    await waitFor(() => expect(pageEl).not.toHaveAttribute('data-reset-phase'), { timeout: 2000 })
  }, 10000)

  it('shows recoverable load, send, and reset errors', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: 'Load failed' }, 500))
      .mockResolvedValueOnce(
        jsonResponse({
          conversationId: 'stored-id',
          nodeId: 'welcome',
          quickReplies: [],
          messages: [],
        })
      )
      .mockResolvedValueOnce(jsonResponse({ error: 'Send failed' }, 500))
      .mockResolvedValueOnce(jsonResponse({ error: 'Reset failed' }, 500))
    vi.stubGlobal('fetch', fetch)
    sessionStorage.setItem('chat.conversationId', 'stored-id')
    const user = userEvent.setup()

    render(<ChatPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Load failed')
    await user.click(screen.getByRole('button', { name: 'Retry loading' }))

    const input = await screen.findByLabelText('Message input')
    await user.type(input, 'Hello')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Send failed')

    await user.click(screen.getByRole('button', { name: 'Reset conversation' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Reset failed')
    expect(screen.getByText('Hello')).toBeInTheDocument()
  })

  it('creates and reuses a session-stored conversation ID', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          conversationId: 'new-id',
          nodeId: 'welcome',
          quickReplies: [],
          messages: [],
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          conversationId: 'new-id',
          nodeId: 'welcome',
          quickReplies: [],
          messages: [backendMessage('client', 'Hello')],
        })
      )
    vi.stubGlobal('fetch', fetch)
    const user = userEvent.setup()

    render(<ChatPage />)
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
    const input = await screen.findByLabelText('Message input')
    const conversationId = sessionStorage.getItem('chat.conversationId')
    expect(conversationId).toBeTruthy()
    expect(fetch.mock.calls[0][0]).toContain(`conversationId=${conversationId}`)

    await user.type(input, 'Hello')
    await user.click(screen.getByRole('button', { name: 'Send' }))

    expect(JSON.parse(fetch.mock.calls[1][1].body).conversationId).toBe(conversationId)
  })

  it('triggers supported frontend effects on new bot messages and ignores history/unsupported effects', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          conversationId: 'stored-id',
          nodeId: 'welcome',
          quickReplies: [],
          messages: [backendMessage('bot', 'Old cannon message', '0', ['cannon'])],
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          conversationId: 'stored-id',
          nodeId: 'ask_ship',
          quickReplies: [],
          messages: [
            backendMessage('client', 'Tell me about your ship', '1'),
            backendMessage('bot', 'Boom! Forty cannon!', '1', ['cannon']),
          ],
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          conversationId: 'stored-id',
          nodeId: 'ask_walk_plank',
          quickReplies: [],
          messages: [
            backendMessage('client', 'Walk the plank', '2'),
            backendMessage('bot', 'Smouldering beard!', '2', ['smoke_beard']),
          ],
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          conversationId: 'stored-id',
          nodeId: 'ask_favorite_song',
          quickReplies: [],
          messages: [
            backendMessage('client', 'Favorite song', '3'),
            backendMessage('bot', 'A sea shanty!', '3', ['dance']),
          ],
        })
      )

    vi.stubGlobal('fetch', fetch)
    sessionStorage.setItem('chat.conversationId', 'stored-id')
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const user = userEvent.setup()

    const { container } = render(<ChatPage />)
    expect(await screen.findByText('Old cannon message')).toBeInTheDocument()

    // Historical effects should not replay on initial load
    const pageEl = container.querySelector('.chat-page')
    expect(pageEl).not.toHaveAttribute('data-effect')

    const input = screen.getByLabelText('Message input')

    // Trigger cannon effect
    await user.type(input, 'Tell me about your ship')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('Boom! Forty cannon!', {}, { timeout: 2000 })).toBeInTheDocument()
    expect(pageEl).toHaveAttribute('data-effect', 'cannon')
    expect(container.querySelector('.chat-page__effect-overlay--cannon')).toBeInTheDocument()

    // Wait for cannon effect to clear
    await waitFor(() => expect(pageEl).not.toHaveAttribute('data-effect'), { timeout: 2000 })

    // Trigger smoke_beard effect
    await user.type(input, 'Walk the plank')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('Smouldering beard!', {}, { timeout: 2000 })).toBeInTheDocument()
    expect(pageEl).toHaveAttribute('data-effect', 'smoke_beard')
    expect(container.querySelector('.chat-layout__beard-smoke')).toBeInTheDocument()

    // Unsupported effect ('dance') should not replace or trigger an effect once cleared
    await waitFor(() => expect(pageEl).not.toHaveAttribute('data-effect'), { timeout: 4000 })
    await user.type(input, 'Favorite song')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('A sea shanty!', {}, { timeout: 2000 })).toBeInTheDocument()
    expect(pageEl).not.toHaveAttribute('data-effect')
  }, 15000)
})
