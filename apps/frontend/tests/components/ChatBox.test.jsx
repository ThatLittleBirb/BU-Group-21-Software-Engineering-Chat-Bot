/**
 * @fileoverview Integration and interaction tests for the `ChatBox` React class component.
 */

import { createRef } from 'react'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import ChatBox from '../../src/ChatBox.jsx'

describe('ChatBox component', () => {
  it('renders an empty conversation state by default with disabled Send button', () => {
    render(<ChatBox />)

    expect(
      screen.getByText('No messages yet. Start the conversation below.')
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument()
  })

  it('renders Settings when an onSettingsClick handler is provided', async () => {
    const user = userEvent.setup()
    const onSettingsClick = vi.fn()
    render(<ChatBox onSettingsClick={onSettingsClick} />)

    await user.click(screen.getByRole('button', { name: 'Settings' }))

    expect(onSettingsClick).toHaveBeenCalledOnce()
  })

  it('sends user messages via both Send button click and Enter key, ignoring whitespace', async () => {
    const user = userEvent.setup()
    const onSendMessage = vi.fn()
    render(<ChatBox onSendMessage={onSendMessage} />)

    const input = screen.getByLabelText('Message input')
    const sendButton = screen.getByRole('button', { name: 'Send' })

    await user.type(input, '   ')
    expect(sendButton).toBeDisabled()

    await user.clear(input)
    await user.type(input, 'Hello Alfred!')
    expect(sendButton).toBeEnabled()
    await user.click(sendButton)

    expect(screen.getByText('Hello Alfred!')).toBeInTheDocument()
    expect(input).toHaveValue('')
    expect(onSendMessage).toHaveBeenCalledTimes(1)
    expect(onSendMessage.mock.calls[0][0].text).toBe('Hello Alfred!')

    await user.type(input, 'Tell me about evolution{Enter}')
    expect(screen.getByText('Tell me about evolution')).toBeInTheDocument()
    expect(onSendMessage).toHaveBeenCalledTimes(2)
  })

  it('renders initialMessages with rich attachments, handles quick replies, and resets cleanly', async () => {
    const user = userEvent.setup()
    const onSelectQuickReply = vi.fn()
    const onReset = vi.fn()

    render(
      <ChatBox
        botName="Blackbeard"
        initialMessages={[
          {
            sender: 'bot',
            text: 'Ahoy! Watch this chronicle:',
            attachments: [
              {
                type: 'youtube',
                url: 'https://youtu.be/dQw4w9WgXcQ',
                title: 'Pirate Chronicle',
              },
            ],
          },
        ]}
        initialQuickReplies={[
          { label: 'Tell me about your ship.', target: 'ask_ship' },
          { label: 'What happened to you?', target: 'what_happened' },
        ]}
        onSelectQuickReply={onSelectQuickReply}
        onReset={onReset}
      />
    )

    expect(screen.getByText('Ahoy! Watch this chronicle:')).toBeInTheDocument()
    expect(screen.getByTitle('Pirate Chronicle')).toBeInTheDocument()

    const quickReplyBtn = screen.getByRole('button', {
      name: 'Tell me about your ship.',
    })
    await user.click(quickReplyBtn)

    expect(onSelectQuickReply).toHaveBeenCalledTimes(1)
    expect(onSelectQuickReply.mock.calls[0][0].target).toBe('ask_ship')
    expect(screen.getAllByRole('article')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(onReset).toHaveBeenCalledTimes(1)
    expect(screen.getAllByRole('article')).toHaveLength(1)
  })

  it('displays typing state and dispatches onEffectTrigger and onLocationDiscover on incoming messages', () => {
    const chatRef = createRef()
    const onEffectTrigger = vi.fn()
    const onLocationDiscover = vi.fn()

    const { rerender } = render(
      <ChatBox
        ref={chatRef}
        botName="Blackbeard"
        isTyping={true}
        onEffectTrigger={onEffectTrigger}
        onLocationDiscover={onLocationDiscover}
      />
    )

    expect(screen.getByRole('status')).toHaveTextContent('Blackbeard is typing...')
    expect(screen.getByLabelText('Message input')).toBeDisabled()

    rerender(
      <ChatBox
        ref={chatRef}
        botName="Blackbeard"
        isTyping={false}
        onEffectTrigger={onEffectTrigger}
        onLocationDiscover={onLocationDiscover}
      />
    )

    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    act(() => {
      chatRef.current.receiveMessage({
        sender: 'bot',
        text: 'We sailed through Ocracoke Inlet!',
        effects: ['dance'],
        locationDiscover: 'ocracoke_inlet',
      })
    })

    expect(screen.getByText('We sailed through Ocracoke Inlet!')).toBeInTheDocument()
    expect(onEffectTrigger).toHaveBeenCalledWith(['dance'], expect.any(Object))
    expect(onLocationDiscover).toHaveBeenCalledWith('ocracoke_inlet', expect.any(Object))
  })

  it('restores keyboard focus to the message input after typing completes', async () => {
    const user = userEvent.setup()
    const chatRef = createRef()
    const { rerender } = render(<ChatBox ref={chatRef} isTyping={false} />)

    const input = screen.getByLabelText('Message input')
    await user.click(input)
    expect(input).toHaveFocus()

    rerender(<ChatBox ref={chatRef} isTyping={true} />)
    expect(input).toBeDisabled()

    rerender(<ChatBox ref={chatRef} isTyping={false} />)
    expect(input).toBeEnabled()
    expect(input).toHaveFocus()
  })

  it('does not steal focus if the user moved focus elsewhere while typing', async () => {
    const user = userEvent.setup()
    const chatRef = createRef()
    const { rerender } = render(
      <ChatBox ref={chatRef} isTyping={false} onSettingsClick={vi.fn()} />
    )

    const input = screen.getByLabelText('Message input')
    await user.click(input)
    expect(input).toHaveFocus()

    rerender(<ChatBox ref={chatRef} isTyping={true} onSettingsClick={vi.fn()} />)
    const settingsBtn = screen.getByRole('button', { name: 'Settings' })
    await user.click(settingsBtn)
    expect(settingsBtn).toHaveFocus()

    rerender(<ChatBox ref={chatRef} isTyping={false} onSettingsClick={vi.fn()} />)
    expect(settingsBtn).toHaveFocus()
  })

  it('re-exports all public OOP models, registries, and React class components from barrel index', async () => {
    const barrel = await import('../../src/chatbox/index.js')
    expect(barrel.ChatBox).toBe(ChatBox)
    expect(typeof barrel.Message).toBe('function')
    expect(typeof barrel.MessageComponent).toBe('function')
    expect(typeof barrel.YoutubeComponent).toBe('function')
    expect(typeof barrel.ImageComponent).toBe('function')
    expect(typeof barrel.SongComponent).toBe('function')
    expect(typeof barrel.TextComponent).toBe('function')
    expect(typeof barrel.FallbackComponent).toBe('function')
    expect(typeof barrel.QuickReplyBar).toBe('function')
    expect(typeof barrel.ComponentRegistry).toBe('function')
    expect(typeof barrel.AttachmentFactory).toBe('function')
    expect(typeof barrel.ChatSession).toBe('function')
    expect(typeof barrel.MessageModel).toBe('function')
  })
})
