/**
 * @fileoverview Image message component extending `MessageComponent`.
 */

import ImageAttachment from '../models/ImageAttachment.js'
import MessageComponent from './MessageComponent.jsx'

/**
 * @typedef {object} ImageComponentState
 * @property {boolean} hasError - Whether the underlying `<img>` failed to load.
 */

/**
 * Renders an image attachment with lazy loading, optional caption, and broken-image fallback.
 *
 * @augments {MessageComponent}
 */
export default class ImageComponent extends MessageComponent {
  /**
   * Creates a new `ImageComponent` instance.
   *
   * @param {import('./MessageComponent.jsx').MessageComponentProps} props - Component properties.
   */
  constructor(props) {
    super(props)

    /** @type {ImageComponentState} */
    this.state = {
      hasError: false,
    }

    this.handleImageError = this.handleImageError.bind(this)
  }

  /**
   * Resets the error state if the attachment URL changes across renders.
   *
   * @param {import('./MessageComponent.jsx').MessageComponentProps} prevProps - Previous component props.
   * @returns {void}
   */
  componentDidUpdate(prevProps) {
    const prevUrl = prevProps.attachment && typeof prevProps.attachment === 'object'
      ? prevProps.attachment.url
      : ''
    const nextUrl = this.getAttachment().url
    if (prevUrl !== nextUrl && this.state.hasError) {
      this.setState({ hasError: false })
    }
  }

  /**
   * Returns `'img'` as the canonical component type slug.
   *
   * @returns {string} `'img'`
   */
  getComponentType() {
    return 'img'
  }

  /**
   * Handles native `<img>` load failures by transitioning into the fallback state.
   *
   * @returns {void}
   */
  handleImageError() {
    if (!this.state.hasError) {
      this.setState({ hasError: true })
    }
  }

  /**
   * Renders the `<figure>` and `<img>` elements or an accessible fallback when invalid/broken.
   *
   * @returns {import('react').ReactNode} Image figure JSX or fallback notice.
   */
  renderContent() {
    const image = ImageAttachment.fromJSON(this.getAttachment())
    if (!image.isValidUrl() || this.state.hasError) {
      return this.renderFallback('Unable to load image attachment.')
    }

    return (
      <figure className="chatbox__figure">
        <img
          className="chatbox__image"
          src={image.url}
          alt={image.alt}
          loading="lazy"
          onError={this.handleImageError}
        />
        {image.caption ? (
          <figcaption className="chatbox__caption">{image.caption}</figcaption>
        ) : null}
      </figure>
    )
  }
}
