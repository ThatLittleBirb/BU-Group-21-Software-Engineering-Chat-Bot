/**
 * @fileoverview YouTube video embed component extending `MessageComponent`.
 */

import YoutubeAttachment from '../models/YoutubeAttachment.js'
import MessageComponent from './MessageComponent.jsx'

/**
 * Renders a responsive 16:9 YouTube video embed iframe from watch, share, shorts, or embed URLs.
 *
 * @augments {MessageComponent}
 */
export default class YoutubeComponent extends MessageComponent {
  /**
   * Creates a new `YoutubeComponent` instance.
   *
   * @param {import('./MessageComponent.jsx').MessageComponentProps} props - Component properties.
   */
  constructor(props) {
    super(props)
  }

  /**
   * Returns `'youtube'` as the canonical component type slug.
   *
   * @returns {string} `'youtube'`
   */
  getComponentType() {
    return 'youtube'
  }

  /**
   * Renders the responsive YouTube `<iframe>` or a fallback notice when the URL cannot be parsed.
   *
   * @returns {import('react').ReactNode} YouTube embed JSX or fallback notice.
   */
  renderContent() {
    const youtube = YoutubeAttachment.fromJSON(this.getAttachment())
    const embedUrl = youtube.getEmbedUrl()

    if (!embedUrl) {
      return this.renderFallback('Invalid or unsupported YouTube video URL.')
    }

    return (
      <div className="chatbox__youtube-wrapper">
        <iframe
          className="chatbox__youtube-iframe"
          src={embedUrl}
          title={youtube.title}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      </div>
    )
  }
}
