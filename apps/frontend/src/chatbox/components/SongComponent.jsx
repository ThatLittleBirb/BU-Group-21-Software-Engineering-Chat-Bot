/**
 * @fileoverview Song/audio message component extending `MessageComponent`.
 */

import SongAttachment from '../models/SongAttachment.js'
import MessageComponent from './MessageComponent.jsx'

/**
 * Renders either an embedded Spotify player iframe or a native HTML5 `<audio>` player.
 *
 * @augments {MessageComponent}
 */
export default class SongComponent extends MessageComponent {
  /**
   * Creates a new `SongComponent` instance.
   *
   * @param {import('./MessageComponent.jsx').MessageComponentProps} props - Component properties.
   */
  constructor(props) {
    super(props)
  }

  /**
   * Returns `'song'` as the canonical component type slug.
   *
   * @returns {string} `'song'`
   */
  getComponentType() {
    return 'song'
  }

  /**
   * Renders a Spotify embed `<iframe>`, an HTML5 `<audio>` element, or a fallback notice.
   *
   * @returns {import('react').ReactNode} Song player JSX or fallback notice.
   */
  renderContent() {
    const song = SongAttachment.fromJSON(this.getAttachment())
    const mediaKind = song.getMediaKind()
    const embedUrl = song.getEmbedUrl()

    if (mediaKind === 'spotify' && embedUrl) {
      return (
        <iframe
          className="chatbox__song-iframe"
          src={embedUrl}
          title={song.title}
          loading="lazy"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        />
      )
    }

    if (mediaKind === 'audio' && embedUrl) {
      return (
        <audio
          className="chatbox__audio"
          controls
          src={embedUrl}
          aria-label={song.title}
        />
      )
    }

    return this.renderFallback('Unable to load song attachment.')
  }
}
