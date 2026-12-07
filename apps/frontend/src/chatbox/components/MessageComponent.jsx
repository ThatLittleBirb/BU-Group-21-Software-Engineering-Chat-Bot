/**
 * @fileoverview Base React ES6 class component for polymorphic chat message widgets.
 */

import { Component } from 'react'

/**
 * @typedef {object} MessageComponentProps
 * @property {import('../models/AttachmentModel.js').default | Record<string, unknown>} [attachment] - Attachment model or raw payload.
 * @property {string} [className] - Optional extra CSS class names for the outer wrapper.
 */

/**
 * Abstract-style base React class component extended by `TextComponent`, `ImageComponent`,
 * `SongComponent`, `YoutubeComponent`, `FallbackComponent`, and custom widgets.
 *
 * @augments {Component<MessageComponentProps>}
 */
export default class MessageComponent extends Component {
  /**
   * Creates a new `MessageComponent` instance.
   *
   * @param {MessageComponentProps} props - Component properties.
   */
  constructor(props) {
    super(props)
  }

  /**
   * Returns the raw or hydrated attachment object passed via props.
   *
   * @returns {Record<string, unknown>} Safe attachment object.
   */
  getAttachment() {
    const { attachment } = this.props
    return attachment && typeof attachment === 'object'
      ? /** @type {Record<string, unknown>} */ (attachment)
      : {}
  }

  /**
   * Returns the canonical component type identifier used for CSS hooks and test selectors.
   *
   * @returns {string} Lowercase component type slug.
   */
  getComponentType() {
    const rawType = this.getAttachment().type
    return typeof rawType === 'string' && rawType.trim().length > 0
      ? rawType.trim().toLowerCase()
      : 'generic'
  }

  /**
   * Builds the space-delimited CSS class name string for the outer component wrapper.
   *
   * @returns {string} Combined CSS class names.
   */
  getContainerClassName() {
    const base = `chatbox__component chatbox__component--${this.getComponentType()}`
    const extra = typeof this.props.className === 'string' ? this.props.className.trim() : ''
    return extra ? `${base} ${extra}` : base
  }

  /**
   * Renders an accessible fallback notice when an attachment is unsupported or fails to load.
   *
   * @param {string} reason - Human-readable explanation displayed inside the fallback block.
   * @returns {import('react').ReactNode} Fallback JSX notice.
   */
  renderFallback(reason) {
    return (
      <div className="chatbox__component-fallback" role="note">
        {reason}
      </div>
    )
  }

  /**
   * Renders the inner content of this message component. Subclasses override this method.
   *
   * @returns {import('react').ReactNode} Inner component JSX.
   */
  renderContent() {
    return this.renderFallback('Unsupported message component.')
  }

  /**
   * Renders the standardized outer container around `renderContent()`.
   *
   * @returns {import('react').ReactNode} Rendered message component JSX, or `null` if content is `null`.
   */
  render() {
    const content = this.renderContent()
    if (content === null) {
      return null
    }

    return (
      <div
        className={this.getContainerClassName()}
        data-component-type={this.getComponentType()}
      >
        {content}
      </div>
    )
  }
}
