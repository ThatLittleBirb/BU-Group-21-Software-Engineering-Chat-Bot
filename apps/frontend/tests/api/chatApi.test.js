import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ChatApiError,
  clearConversation,
  getConversation,
  mapBackendMessage,
  sendChatMessage,
} from '../../src/api/chatApi.js'

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  }
}

function backendMessage(author, text) {
  return {
    author,
    timestamp: { at: '2026-12-07T12:00:00.000Z', processing_id: '1' },
    message_content: {
      text,
      attachments: [{ type: 'img', url: '/map.png' }],
      effects: ['sparkle'],
      locationDiscover: 'harbor',
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('chat API client', () => {
  it('maps backend message fields to frontend message fields', () => {
    expect(mapBackendMessage(backendMessage('client', 'Ahoy'))).toEqual({
      sender: 'user',
      text: 'Ahoy',
      timestamp: '2026-12-07T12:00:00.000Z',
      attachments: [{ type: 'img', url: '/map.png' }],
      effects: ['sparkle'],
      locationDiscover: 'harbor',
    })
  })

  it('loads conversation history with an encoded conversation ID', async () => {
    const fetch = vi.fn().mockResolvedValue(
      jsonResponse({
        conversationId: 'room id',
        nodeId: 'welcome',
        quickReplies: [{ label: 'Continue', target: 'continue' }],
        messages: [backendMessage('bot', 'Welcome')],
      })
    )
    vi.stubGlobal('fetch', fetch)

    const history = await getConversation('room id')

    expect(fetch).toHaveBeenCalledWith(
      '/api/getmessages?conversationId=room+id',
      undefined
    )
    expect(history.messages[0].author).toBe('bot')
    expect(history.quickReplies).toEqual([{ label: 'Continue', target: 'continue' }])
    expect(mapBackendMessage(history.messages[0]).sender).toBe('bot')
  })

  it('posts text and quick-reply messages using the backend contract', async () => {
    const fetch = vi.fn().mockResolvedValue(
      jsonResponse({
        conversationId: 'room-1',
        nodeId: 'next',
        quickReplies: [],
        messages: [backendMessage('client', 'Continue'), backendMessage('bot', 'Done')],
      })
    )
    vi.stubGlobal('fetch', fetch)

    await sendChatMessage({
      conversationId: 'room-1',
      message: 'Continue',
      targetNode: 'next',
    })

    expect(fetch).toHaveBeenCalledWith('/api/sendmessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: 'room-1',
        message: 'Continue',
        targetNode: 'next',
      }),
    })
  })

  it('omits targetNode for ordinary text messages', async () => {
    const fetch = vi.fn().mockResolvedValue(
      jsonResponse({
        conversationId: 'room-1',
        nodeId: 'next',
        quickReplies: [],
        messages: [backendMessage('client', 'Hi')],
      })
    )
    vi.stubGlobal('fetch', fetch)

    await sendChatMessage({ conversationId: 'room-1', message: 'Hi' })

    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      conversationId: 'room-1',
      message: 'Hi',
    })
  })

  it('deletes only the requested conversation and validates confirmation', async () => {
    const fetch = vi.fn().mockResolvedValue(
      jsonResponse({ conversationId: 'room-1', cleared: true })
    )
    vi.stubGlobal('fetch', fetch)

    await expect(clearConversation('room-1')).resolves.toEqual({
      conversationId: 'room-1',
      cleared: true,
    })
    expect(fetch).toHaveBeenCalledWith(
      '/api/clearchat?conversationId=room-1',
      { method: 'DELETE' }
    )
  })

  it('surfaces server, network, and malformed-payload errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'Bad input' }, 400)))
    await expect(getConversation('room-1')).rejects.toMatchObject({
      name: 'ChatApiError',
      message: 'Bad input',
      status: 400,
    })

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    await expect(getConversation('room-1')).rejects.toThrow('Unable to reach the chat service: offline')

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ messages: [] })))
    await expect(getConversation('room-1')).rejects.toBeInstanceOf(ChatApiError)
  })

  it('rejects invalid backend messages and quick replies', async () => {
    expect(() => mapBackendMessage({ author: 'unknown' })).toThrow('invalid message')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          conversationId: 'room-1',
          nodeId: 'welcome',
          quickReplies: [{ label: 'Missing target' }],
          messages: [],
        })
      )
    )
    await expect(getConversation('room-1')).rejects.toThrow('invalid quick reply')
  })
})
