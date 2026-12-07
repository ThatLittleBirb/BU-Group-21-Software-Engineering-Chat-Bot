/**
 * @fileoverview Component tests for the `Message` React class component.
 */

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Message from '../../src/chatbox/components/Message.jsx'

describe('Message component', () => {
  it('renders user and bot alignment classes, sender labels, and timestamps', () => {
    const { rerender } = render(
      <Message
        botName="Alfred Russel Wallace"
        message={{
          sender: 'bot',
          text: 'Greetings from the Malay Archipelago!',
          timestamp: '14:30',
        }}
      />
    )

    const article = screen.getByRole('article')
    expect(article).toHaveClass('chatbox__message', 'chatbox__message--bot')
    expect(article).toHaveAttribute('data-sender', 'bot')
    expect(screen.getByText('Alfred Russel Wallace')).toBeInTheDocument()
    expect(screen.getByText('14:30')).toBeInTheDocument()
    expect(screen.getByText('Greetings from the Malay Archipelago!')).toBeInTheDocument()

    rerender(
      <Message
        userName="Explorer"
        message={{
          sender: 'user',
          text: 'Tell me about the Wallace Line.',
        }}
      />
    )

    expect(screen.getByRole('article')).toHaveClass('chatbox__message--user')
    expect(screen.getByText('Explorer')).toBeInTheDocument()
    expect(screen.getByText('Tell me about the Wallace Line.')).toBeInTheDocument()
  })

  it('renders polymorphic attachments (image, song, YouTube, unknown) and metadata attributes', () => {
    render(
      <Message
        message={{
          sender: 'bot',
          text: 'Here are historical records:',
          effects: ['beheaded', 'shake'],
          locationDiscover: 'ternate_island',
          attachments: [
            {
              type: 'img',
              url: 'https://example.com/map.png',
              alt: 'Archipelago map',
            },
            {
              type: 'youtube',
              url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
              title: 'Wallace Lecture',
            },
            {
              type: 'song',
              url: 'https://open.spotify.com/embed/track/1YFHInvslSeVXa91xNNSoQ',
              title: 'Period Music',
            },
            {
              type: 'mystery_box',
              url: 'https://example.com/box',
            },
          ],
        }}
      />
    )

    const article = screen.getByRole('article')
    expect(article).toHaveAttribute('data-effects', 'beheaded,shake')
    expect(article).toHaveAttribute('data-location-discover', 'ternate_island')

    expect(screen.getByRole('img', { name: 'Archipelago map' })).toBeInTheDocument()
    expect(screen.getByTitle('Wallace Lecture')).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'
    )
    expect(screen.getByTitle('Period Music')).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent(
      'Unsupported attachment type: "mystery_box".'
    )
  })
})
