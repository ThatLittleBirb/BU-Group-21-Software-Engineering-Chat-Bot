/**
 * @fileoverview Component tests for `MessageComponent`, its subclasses, and `ComponentRegistry`.
 */

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ComponentRegistry from '../../src/chatbox/components/ComponentRegistry.js'
import FallbackComponent from '../../src/chatbox/components/FallbackComponent.jsx'
import ImageComponent from '../../src/chatbox/components/ImageComponent.jsx'
import MessageComponent from '../../src/chatbox/components/MessageComponent.jsx'
import SongComponent from '../../src/chatbox/components/SongComponent.jsx'
import TextComponent from '../../src/chatbox/components/TextComponent.jsx'
import YoutubeComponent from '../../src/chatbox/components/YoutubeComponent.jsx'

describe('MessageComponent base class and custom extension', () => {
  it('renders a default unsupported fallback when instantiated directly', () => {
    render(<MessageComponent attachment={{ type: 'custom' }} className="extra-cls" />)
    const note = screen.getByRole('note')
    expect(note).toHaveTextContent('Unsupported message component.')
    expect(note.parentElement).toHaveClass(
      'chatbox__component',
      'chatbox__component--custom',
      'extra-cls'
    )
  })

  it('can be extended by custom MessageComponent subclasses and registered in ComponentRegistry', () => {
    /**
     * Custom map widget extending `MessageComponent` to verify OOP extensibility.
     */
    class MapComponent extends MessageComponent {
      /**
       * Returns `'map'` component slug.
       *
       * @returns {string} `'map'`
       */
      getComponentType() {
        return 'map'
      }

      /**
       * Renders custom map coordinates.
       *
       * @returns {import('react').ReactNode} Custom map JSX.
       */
      renderContent() {
        const att = this.getAttachment()
        return <span data-testid="map-coords">{String(att.coords || '0,0')}</span>
      }
    }

    const registry = new ComponentRegistry()
    registry.register('map', MapComponent)
    expect(registry.has('map')).toBe(true)

    const Resolved = registry.resolve('MAP')
    render(<Resolved attachment={{ type: 'map', coords: '51.5,-0.1' }} />)
    expect(screen.getByTestId('map-coords')).toHaveTextContent('51.5,-0.1')

    expect(() => registry.register('', MapComponent)).toThrow(TypeError)
    expect(() =>
      registry.register('invalid', /** @type {never} */ (function NotASubclass() {}))
    ).toThrow(TypeError)
  })
})

describe('TextComponent', () => {
  it('renders paragraph text from direct text prop or attachment payload and skips empty text', () => {
    const { rerender, container } = render(<TextComponent text="Hello from prop!" />)
    expect(screen.getByText('Hello from prop!')).toBeInTheDocument()

    rerender(<TextComponent attachment={{ type: 'text', content: 'Hello from attachment!' }} />)
    expect(screen.getByText('Hello from attachment!')).toBeInTheDocument()

    rerender(<TextComponent text="   " />)
    expect(container.firstChild).toBeNull()
  })
})

describe('ImageComponent', () => {
  it('renders a valid image with alt text and optional caption', () => {
    render(
      <ImageComponent
        attachment={{
          type: 'img',
          url: 'https://example.com/ship.jpg',
          alt: 'Pirate ship',
          caption: 'Queen Anne Revenge',
        }}
      />
    )

    const img = screen.getByRole('img', { name: 'Pirate ship' })
    expect(img).toHaveAttribute('src', 'https://example.com/ship.jpg')
    expect(screen.getByText('Queen Anne Revenge')).toBeInTheDocument()
  })

  it('switches to fallback on image load error and recovers when URL prop changes', () => {
    const { rerender } = render(
      <ImageComponent
        attachment={{
          type: 'img',
          url: 'https://example.com/broken.jpg',
          alt: 'Broken image',
        }}
      />
    )

    fireEvent.error(screen.getByRole('img', { name: 'Broken image' }))
    expect(screen.getByRole('note')).toHaveTextContent('Unable to load image attachment.')

    rerender(
      <ImageComponent
        attachment={{
          type: 'img',
          url: 'https://example.com/recovered.jpg',
          alt: 'Recovered image',
        }}
      />
    )
    expect(screen.getByRole('img', { name: 'Recovered image' })).toBeInTheDocument()
  })

  it('renders fallback immediately for invalid URLs', () => {
    render(<ImageComponent attachment={{ type: 'img', url: 'not-a-url' }} />)
    expect(screen.getByRole('note')).toHaveTextContent('Unable to load image attachment.')
  })
})

describe('SongComponent', () => {
  it('renders a Spotify embed iframe for Spotify URLs', () => {
    render(
      <SongComponent
        attachment={{
          type: 'song',
          url: 'https://open.spotify.com/track/1YFHInvslSeVXa91xNNSoQ',
          title: 'Pirate Shanty',
        }}
      />
    )

    const iframe = screen.getByTitle('Pirate Shanty')
    expect(iframe.tagName).toBe('IFRAME')
    expect(iframe).toHaveAttribute(
      'src',
      'https://open.spotify.com/embed/track/1YFHInvslSeVXa91xNNSoQ'
    )
  })

  it('renders a native HTML5 <audio> element for direct audio files and fallback for bad URLs', () => {
    const { rerender } = render(
      <SongComponent
        attachment={{
          type: 'song',
          url: 'https://cdn.example.com/shanty.ogg',
          title: 'Crew Audio',
        }}
      />
    )

    const audio = screen.getByLabelText('Crew Audio')
    expect(audio.tagName).toBe('AUDIO')
    expect(audio).toHaveAttribute('src', 'https://cdn.example.com/shanty.ogg')

    rerender(<SongComponent attachment={{ type: 'song', url: 'https://example.com/page' }} />)
    expect(screen.getByRole('note')).toHaveTextContent('Unable to load song attachment.')
  })
})

describe('YoutubeComponent', () => {
  it('normalizes YouTube URLs into a privacy-enhanced responsive iframe', () => {
    render(
      <YoutubeComponent
        attachment={{
          type: 'youtube',
          url: 'https://youtu.be/dQw4w9WgXcQ',
          title: 'Documentary Clip',
        }}
      />
    )

    const iframe = screen.getByTitle('Documentary Clip')
    expect(iframe.tagName).toBe('IFRAME')
    expect(iframe).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'
    )
  })

  it('renders an accessible fallback when given an invalid YouTube URL', () => {
    render(
      <YoutubeComponent
        attachment={{
          type: 'youtube',
          url: 'https://example.com/not-youtube',
        }}
      />
    )

    expect(screen.getByRole('note')).toHaveTextContent(
      'Invalid or unsupported YouTube video URL.'
    )
  })
})

describe('FallbackComponent', () => {
  it('displays the unrecognized attachment type name', () => {
    render(<FallbackComponent attachment={{ type: '3d-hologram' }} />)
    expect(screen.getByRole('note')).toHaveTextContent(
      'Unsupported attachment type: "3d-hologram".'
    )
  })
})
