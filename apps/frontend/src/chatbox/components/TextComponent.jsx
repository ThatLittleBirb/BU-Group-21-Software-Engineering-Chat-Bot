/**
 * @fileoverview Text message component extending `MessageComponent`.
 */

import TextAttachment from '../models/TextAttachment.js'
import MessageComponent from './MessageComponent.jsx'

/**
 * @typedef {object} TextComponentProps
 * @property {TextAttachment | Record<string, unknown>} [attachment] - Optional `TextAttachment` model or raw payload.
 * @property {string} [text] - Optional direct text prop override.
 * @property {string} [className] - Optional extra CSS class names.
 */

/**
 * Renders formatted text content inside a chat message bubble.
 *
 * @augments {MessageComponent}
 */
export default class TextComponent extends MessageComponent {
  /**
   * Creates a new `TextComponent` instance.
   *
   * @param {TextComponentProps} props - Component properties.
   */
  constructor(props) {
    super(props)
  }

  /**
   * Returns `'text'` as the canonical component type slug.
   *
   * @returns {string} `'text'`
   */
  getComponentType() {
    return 'text'
  }

  /**
   * Resolves the text string from either `props.text` or `props.attachment`.
   *
   * @returns {string} Resolved text content.
   */
  getTextContent() {
    if (typeof this.props.text === 'string') {
      return this.props.text
    }
    const model = TextAttachment.fromJSON(this.getAttachment())
    return model.content
  }

  /**
   * Renders the text paragraph when non-empty, or `null` for blank text.
   *
   * @returns {import('react').ReactNode} Paragraph JSX or `null`.
   */
  renderContent() {
    const content = this.getTextContent()
    if (content.trim().length === 0) {
      return null
    }

    return <p className="chatbox__text">{content}</p>
  }
}
