/**
 * @fileoverview Unit tests for `QuickReplyModel`, `MessageModel`, and `ChatSession`.
 */

import { describe, expect, it, vi } from 'vitest'
import ChatSession from '../../src/chatbox/models/ChatSession.js'
import ImageAttachment from '../../src/chatbox/models/ImageAttachment.js'
import MessageModel from '../../src/chatbox/models/MessageModel.js'
import QuickReplyModel from '../../src/chatbox/models/QuickReplyModel.js'
import SongAttachment from '../../src/chatbox/models/SongAttachment.js'

describe('QuickReplyModel', () => {
  it('hydrates valid quick-reply entries matching blackbeard.json', () => {
    const qr = QuickReplyModel.fromJSON({
      label: '  Tell me about your ship. ',
      target: ' ask_ship ',
    })

    expect(qr.id).toMatch(/^qr-\d+$/)
    expect(qr.label).toBe('Tell me about your ship.')
    expect(qr.target).toBe('ask_ship')
    expect(qr.toJSON()).toEqual({
      id: qr.id,
      label: 'Tell me about your ship.',
      target: 'ask_ship',
    })
    expect(QuickReplyModel.fromJSON(qr)).toBe(qr)
  })

  it('throws TypeError when label is missing or blank', () => {
    expect(() => new QuickReplyModel({ label: '   ' })).toThrow(TypeError)
    expect(() => new QuickReplyModel(/** @type {never} */ (null))).toThrow(TypeError)
  })
})

describe('MessageModel', () => {
  it('hydrates blackbeard.json dialogue messages with attachments, effects, and locationDiscover', () => {
    const msg = MessageModel.fromJSON({
      text: 'Harr harr! Listen to this shanty!',
      attachments: [
        {
          type: 'song',
          url: 'https://open.spotify.com/embed/track/1YFHInvslSeVXa91xNNSoQ?utm_source=generator',
        },
        {
          type: 'img',
          url: 'https://example.com/pirate.jpg',
        },
      ],
      effects: ['dance'],
      locationDiscover: 'ocracoke_inlet',
    })

    expect(msg.isBot()).toBe(true)
    expect(msg.isUser()).toBe(false)
    expect(msg.hasText()).toBe(true)
    expect(msg.hasAttachments()).toBe(true)
    expect(msg.attachments[0]).toBeInstanceOf(SongAttachment)
    expect(msg.attachments[1]).toBeInstanceOf(ImageAttachment)
    expect(msg.hasEffects()).toBe(true)
    expect(msg.effects).toEqual(['dance'])
    expect(msg.hasLocationDiscover()).toBe(true)
    expect(msg.locationDiscover).toBe('ocracoke_inlet')

    const serialized = msg.toJSON()
    expect(serialized.sender).toBe('bot')
    expect(serialized.effects).toEqual(['dance'])
    expect(serialized.attachments).toHaveLength(2)
  })

  it('supports shorthand string hydration and user messages', () => {
    const fromString = MessageModel.fromJSON('Ahoy!')
    const userMsg = new MessageModel({ sender: 'user', text: 'Who are you?' })

    expect(fromString.text).toBe('Ahoy!')
    expect(fromString.isBot()).toBe(true)
    expect(userMsg.isUser()).toBe(true)
    expect(MessageModel.fromJSON(userMsg)).toBe(userMsg)
  })
})

describe('ChatSession', () => {
  it('manages sending user messages, ignoring blank input, and notifying subscribers', () => {
    const session = new ChatSession()
    const listener = vi.fn()
    const unsubscribe = session.subscribe(listener)

    expect(session.getMessages()).toEqual([])
    expect(session.sendUserMessage('   ')).toBeNull()
    expect(listener).not.toHaveBeenCalled()

    const sent = session.sendUserMessage('  Hello Wallace!  ')
    expect(sent).not.toBeNull()
    expect(sent?.isUser()).toBe(true)
    expect(sent?.text).toBe('Hello Wallace!')
    expect(session.getMessages()).toHaveLength(1)
    expect(listener).toHaveBeenCalledTimes(1)

    unsubscribe()
    session.sendUserMessage('Second message')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('handles quick-reply selection, typing indicator state, and full session reset', () => {
    const session = new ChatSession({
      initialMessages: [{ sender: 'bot', text: 'Welcome aboard!' }],
      initialQuickReplies: [{ label: 'Tell me about your ship.', target: 'ask_ship' }],
    })

    expect(session.getMessages()).toHaveLength(1)
    expect(session.getQuickReplies()).toHaveLength(1)

    const { reply, message } = session.selectQuickReply(session.getQuickReplies()[0])
    expect(reply.target).toBe('ask_ship')
    expect(message.isUser()).toBe(true)
    expect(message.text).toBe('Tell me about your ship.')
    expect(session.getMessages()).toHaveLength(2)

    session.setQuickReplies([{ label: 'Next question', target: 'next' }])
    session.setTyping(true)
    expect(session.getIsTyping()).toBe(true)

    const restored = session.reset()
    expect(restored.messages).toHaveLength(1)
    expect(restored.messages[0].text).toBe('Welcome aboard!')
    expect(restored.quickReplies).toHaveLength(1)
    expect(restored.quickReplies[0].target).toBe('ask_ship')
    expect(restored.isTyping).toBe(false)
  })

  it('throws TypeError when subscribing with a non-function', () => {
    const session = new ChatSession()
    expect(() => session.subscribe(/** @type {never} */ ('not-a-fn'))).toThrow(TypeError)
  })
})
