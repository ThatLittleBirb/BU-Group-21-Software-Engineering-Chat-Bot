/**
 * @fileoverview React ES6 class component rendering an individual chat message bubble.
 */

import { Component, createElement } from 'react'
import MessageModel from '../models/MessageModel.js'
import ComponentRegistry from './ComponentRegistry.js'
import TextComponent from './TextComponent.jsx'

/**
 * @typedef {object} MessageProps
 * @property {MessageModel | import('../models/MessageModel.js').MessageInit | string} message - Message model or raw payload.
 * @property {string} [botName] - Display name shown on bot messages. Defaults to `'Chatbot'`.
 * @property {string} [userName] - Display name shown on user messages. Defaults to `'You'`.
 * @property {ComponentRegistry} [componentRegistry] - Optional custom `ComponentRegistry` for attachments.
 */

/**
 * Renders a single user or bot message bubble, its text, and its polymorphic `MessageComponent` attachments.
 *
 * @augments {Component<MessageProps>}
 */
export default class Message extends Component {
  /**
   * Creates a new `Message` component instance.
   *
   * @param {MessageProps} props - Component properties.
   */
  constructor(props) {
    super(props)
  }

  /**
   * Normalizes `this.props.message` into a `MessageModel` instance.
   *
   * @returns {MessageModel} Normalized `MessageModel`.
   */
  getMessageModel() {
    return MessageModel.fromJSON(this.props.message)
  }

  /**
   * Returns the active `ComponentRegistry` used to resolve attachment components.
   *
   * @returns {ComponentRegistry} Active `ComponentRegistry` instance.
   */
  getRegistry() {
    return this.props.componentRegistry instanceof ComponentRegistry
      ? this.props.componentRegistry
      : ComponentRegistry.getDefault()
  }

  /**
   * Resolves the human-readable author label for the message header.
   *
   * @param {MessageModel} model - Normalized message model.
   * @returns {string} Display label for the sender.
   */
  getSenderLabel(model) {
    if (model.isUser()) {
      return typeof this.props.userName === 'string' && this.props.userName.trim().length > 0
        ? this.props.userName.trim()
        : 'You'
    }
    return typeof this.props.botName === 'string' && this.props.botName.trim().length > 0
      ? this.props.botName.trim()
      : 'Chatbot'
  }

  /**
   * Renders all attachment models on the message using polymorphic `MessageComponent` subclasses.
   *
   * @param {MessageModel} model - Normalized message model.
   * @returns {import('react').ReactNode} List of rendered attachment components or `null`.
   */
  renderAttachments(model) {
    if (!model.hasAttachments()) {
      return null
    }

    const registry = this.getRegistry()

    return (
      <div className="chatbox__attachments">
        {model.attachments.map((attachment, index) => {
          const ResolvedComponent = registry.resolve(attachment.type)
          const key = attachment.id || `${model.id}-att-${index}`
          return createElement(ResolvedComponent, {
            key,
            attachment,
          })
        })}
      </div>
    )
  }

  /**
   * Renders the complete message bubble `<article>` element.
   *
   * @returns {import('react').ReactNode} Message bubble JSX.
   */
  render() {
    const model = this.getMessageModel()
    const modifier = model.isUser() ? 'chatbox__message--user' : 'chatbox__message--bot'
    const senderLabel = this.getSenderLabel(model)

    return (
      <article
        className={`chatbox__message ${modifier}`}
        data-sender={model.sender}
        data-effects={model.hasEffects() ? model.effects.join(',') : undefined}
        data-location-discover={
          model.hasLocationDiscover() ? model.locationDiscover : undefined
        }
      >
        <header className="chatbox__message-meta">
          <span className="chatbox__sender">{senderLabel}</span>
          {model.timestamp ? (
            <time className="chatbox__timestamp" dateTime={model.timestamp}>
              {model.timestamp}
            </time>
          ) : null}
        </header>

        <div className="chatbox__bubble">
          {model.hasText() ? <TextComponent text={model.text} /> : null}
          {this.renderAttachments(model)}
        </div>
      </article>
    )
  }
}
