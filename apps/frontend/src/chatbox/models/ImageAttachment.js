/**
 * @fileoverview Image attachment model class extending `AttachmentModel`.
 */

import AttachmentModel from './AttachmentModel.js'

/**
 * @typedef {object} ImageAttachmentInit
 * @property {string} [id] - Unique identifier for the attachment.
 * @property {string} [type] - Optional type discriminator (normalized to `'img'`).
 * @property {string} [url] - Image source URL.
 * @property {string} [title] - Accessible title for the image.
 * @property {string} [alt] - Accessible alternative text description.
 * @property {string} [caption] - Optional visible caption displayed beneath the image.
 * @property {Record<string, unknown>} [metadata] - Additional metadata fields.
 */

/**
 * Attachment model representing an image embedded in a chat message (`type: 'img'`).
 *
 * @augments AttachmentModel
 */
export default class ImageAttachment extends AttachmentModel {
  /**
   * Creates a new `ImageAttachment` instance.
   *
   * @param {ImageAttachmentInit} [init] - Initialization options for the image attachment.
   */
  constructor(init = {}) {
    const safeInit = init && typeof init === 'object' ? init : {}
    super({
      ...safeInit,
      type: 'img',
    })

    /** @type {string} */
    this.caption = typeof safeInit.caption === 'string' ? safeInit.caption.trim() : ''

    /** @type {string} */
    this.alt =
      typeof safeInit.alt === 'string' && safeInit.alt.trim().length > 0
        ? safeInit.alt.trim()
        : this.caption || this.title || 'Chat image attachment'
  }

  /**
   * Serializes the image attachment to a plain JSON-compatible object.
   *
   * @returns {Record<string, unknown>} Plain serialized image attachment.
   */
  toJSON() {
    return {
      ...super.toJSON(),
      alt: this.alt,
      caption: this.caption,
    }
  }

  /**
   * Hydrates an `ImageAttachment` from a raw payload or existing instance.
   *
   * @param {ImageAttachment | ImageAttachmentInit} raw - Raw image payload or instance.
   * @returns {ImageAttachment} Hydrated `ImageAttachment`.
   */
  static fromJSON(raw) {
    if (raw instanceof ImageAttachment) {
      return raw
    }
    return new ImageAttachment(raw)
  }
}
