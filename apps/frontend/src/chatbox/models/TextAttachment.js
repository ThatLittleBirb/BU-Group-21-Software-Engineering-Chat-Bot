/**
 * @fileoverview Text attachment model class extending `AttachmentModel`.
 */

import AttachmentModel from './AttachmentModel.js'

/**
 * @typedef {object} TextAttachmentInit
 * @property {string} [id] - Unique identifier for the attachment.
 * @property {string} [type] - Optional type override (defaults to `'text'`).
 * @property {string} [content] - Text content body.
 * @property {string} [text] - Alias for `content` when hydrating raw text objects.
 * @property {string} [title] - Optional heading or title for the text block.
 * @property {Record<string, unknown>} [metadata] - Optional extra metadata.
 */

/**
 * Attachment model representing a rich or standalone text block inside a message.
 *
 * @augments AttachmentModel
 */
export default class TextAttachment extends AttachmentModel {
  /**
   * Creates a new `TextAttachment` instance.
   *
   * @param {TextAttachmentInit} [init] - Initialization properties for the text attachment.
   */
  constructor(init = {}) {
    const safeInit = init && typeof init === 'object' ? init : {}
    super({
      ...safeInit,
      type: 'text',
    })

    const rawContent =
      typeof safeInit.content === 'string'
        ? safeInit.content
        : typeof safeInit.text === 'string'
          ? safeInit.text
          : ''

    /** @type {string} */
    this.content = rawContent
  }

  /**
   * Determines whether this text attachment has non-whitespace characters.
   *
   * @returns {boolean} `true` when `content` contains visible text.
   */
  hasContent() {
    return this.content.trim().length > 0
  }

  /**
   * Serializes the text attachment to a plain JSON-compatible object.
   *
   * @returns {Record<string, unknown>} Plain serialized text attachment.
   */
  toJSON() {
    return {
      ...super.toJSON(),
      content: this.content,
    }
  }

  /**
   * Hydrates a `TextAttachment` from a raw payload or existing instance.
   *
   * @param {TextAttachment | TextAttachmentInit} raw - Raw payload or instance.
   * @returns {TextAttachment} Hydrated `TextAttachment`.
   */
  static fromJSON(raw) {
    if (raw instanceof TextAttachment) {
      return raw
    }
    return new TextAttachment(raw)
  }
}
