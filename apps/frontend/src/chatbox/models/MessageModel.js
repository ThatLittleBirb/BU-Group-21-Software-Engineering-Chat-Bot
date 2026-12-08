/**
 * @fileoverview OOP model class representing a chat message and its attachments/metadata.
 */

import AttachmentFactory from './AttachmentFactory.js'

let messageCounter = 0

/**
 * Generates a unique fallback identifier for a `MessageModel` instance.
 *
 * @returns {string} Generated message identifier.
 */
function createMessageId() {
  messageCounter += 1
  return `msg-${messageCounter}`
}

/**
 * @typedef {'user' | 'bot'} MessageSender
 */

/**
 * @typedef {object} MessageInit
 * @property {string} [id] - Unique message identifier.
 * @property {MessageSender} [sender] - Author of the message (`'user'` or `'bot'`). Defaults to `'bot'`.
 * @property {string} [text] - Primary text body of the message.
 * @property {string} [timestamp] - Optional ISO-8601 or human-readable timestamp.
 * @property {Array<import('./AttachmentModel.js').default | Record<string, unknown>>} [attachments] - List of media/component attachments.
 * @property {string[]} [effects] - Optional animation or UI effect triggers (e.g. `['dance']`).
 * @property {string} [locationDiscover] - Optional unlocked location slug from dialogue metadata.
 */

/**
 * Domain model representing a single turn in the chat transcript, compatible with `blackbeard.json`.
 */
export default class MessageModel {
  /**
   * Creates a new `MessageModel` instance.
   *
   * @param {MessageInit} [init] - Message properties and metadata.
   * @param {AttachmentFactory} [attachmentFactory] - Optional custom attachment factory.
   */
  constructor(init = {}, attachmentFactory = AttachmentFactory.getDefault()) {
    const safeInit = init && typeof init === 'object' ? init : {}
    const factory =
      attachmentFactory instanceof AttachmentFactory
        ? attachmentFactory
        : AttachmentFactory.getDefault()

    /** @type {string} */
    this.id =
      typeof safeInit.id === 'string' && safeInit.id.trim().length > 0
        ? safeInit.id.trim()
        : createMessageId()

    /** @type {MessageSender} */
    this.sender = safeInit.sender === 'user' ? 'user' : 'bot'

    /** @type {string} */
    this.text = typeof safeInit.text === 'string' ? safeInit.text : ''

    /** @type {string} */
    this.timestamp =
      typeof safeInit.timestamp === 'string' ? safeInit.timestamp.trim() : ''

    /** @type {import('./AttachmentModel.js').default[]} */
    this.attachments = Array.isArray(safeInit.attachments)
      ? safeInit.attachments.map((item) => factory.create(item))
      : []

    /** @type {string[]} */
    this.effects = Array.isArray(safeInit.effects)
      ? safeInit.effects
          .filter((effect) => typeof effect === 'string' && effect.trim().length > 0)
          .map((effect) => effect.trim())
      : []

    /** @type {string} */
    this.locationDiscover =
      typeof safeInit.locationDiscover === 'string'
        ? safeInit.locationDiscover.trim()
        : ''
  }

  /**
   * Checks whether this message was authored by the user.
   *
   * @returns {boolean} `true` when `sender === 'user'`.
   */
  isUser() {
    return this.sender === 'user'
  }

  /**
   * Checks whether this message was authored by the historical chatbot character.
   *
   * @returns {boolean} `true` when `sender === 'bot'`.
   */
  isBot() {
    return this.sender === 'bot'
  }

  /**
   * Checks whether the message carries non-whitespace primary text.
   *
   * @returns {boolean} `true` if `text` contains visible characters.
   */
  hasText() {
    return this.text.trim().length > 0
  }

  /**
   * Checks whether the message contains at least one attachment.
   *
   * @returns {boolean} `true` if `attachments.length > 0`.
   */
  hasAttachments() {
    return this.attachments.length > 0
  }

  /**
   * Checks whether the message triggers one or more special effects.
   *
   * @returns {boolean} `true` if `effects.length > 0`.
   */
  hasEffects() {
    return this.effects.length > 0
  }

  /**
   * Checks whether the message unlocks a historical location discovery.
   *
   * @returns {boolean} `true` if `locationDiscover` is non-empty.
   */
  hasLocationDiscover() {
    return this.locationDiscover.length > 0
  }

  /**
   * Serializes the message and all attachments into a plain JSON-compatible object.
   *
   * @returns {Record<string, unknown>} Plain serialized message payload.
   */
  toJSON() {
    return {
      id: this.id,
      sender: this.sender,
      text: this.text,
      timestamp: this.timestamp,
      attachments: this.attachments.map((att) => att.toJSON()),
      effects: [...this.effects],
      locationDiscover: this.locationDiscover,
    }
  }

  /**
   * Hydrates a `MessageModel` from a raw payload (including `blackbeard.json` message entries) or existing model.
   *
   * @param {MessageModel | MessageInit | string} raw - Raw message object, text string, or existing `MessageModel`.
   * @param {AttachmentFactory} [attachmentFactory] - Optional custom attachment factory.
   * @returns {MessageModel} Hydrated `MessageModel` instance.
   */
  static fromJSON(raw, attachmentFactory = AttachmentFactory.getDefault()) {
    if (raw instanceof MessageModel) {
      return raw
    }
    if (typeof raw === 'string') {
      return new MessageModel({ text: raw }, attachmentFactory)
    }
    return new MessageModel(raw, attachmentFactory)
  }
}
