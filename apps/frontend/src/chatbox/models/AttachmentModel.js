/**
 * @fileoverview Base OOP model class representing a chat message attachment.
 */

let attachmentCounter = 0

/**
 * Generates a unique fallback identifier for an attachment instance.
 *
 * @returns {string} Generated attachment identifier.
 */
function createAttachmentId() {
  attachmentCounter += 1
  return `att-${attachmentCounter}`
}

/**
 * @typedef {object} AttachmentInit
 * @property {string} [id] - Unique identifier for the attachment.
 * @property {string} [type] - Attachment type discriminator (e.g. `'img'`, `'song'`, `'youtube'`, `'text'`).
 * @property {string} [url] - Source URL associated with the attachment.
 * @property {string} [title] - Accessible title or label for the attachment.
 * @property {Record<string, unknown>} [metadata] - Additional arbitrary metadata fields.
 */

/**
 * Base class representing an attachment embedded inside a chat message.
 */
export default class AttachmentModel {
  /**
   * Creates a new `AttachmentModel` instance.
   *
   * @param {AttachmentInit} [init] - Initialization fields for the attachment.
   */
  constructor(init = {}) {
    const safeInit = init && typeof init === 'object' ? init : {}

    /** @type {string} */
    this.id =
      typeof safeInit.id === 'string' && safeInit.id.trim().length > 0
        ? safeInit.id.trim()
        : createAttachmentId()

    /** @type {string} */
    this.type =
      typeof safeInit.type === 'string' && safeInit.type.trim().length > 0
        ? safeInit.type.trim().toLowerCase()
        : 'unknown'

    /** @type {string} */
    this.url = typeof safeInit.url === 'string' ? safeInit.url.trim() : ''

    /** @type {string} */
    this.title = typeof safeInit.title === 'string' ? safeInit.title.trim() : ''

    /** @type {Record<string, unknown>} */
    this.metadata =
      safeInit.metadata && typeof safeInit.metadata === 'object'
        ? { ...safeInit.metadata }
        : {}
  }

  /**
   * Checks whether a candidate string is a well-formed HTTP or HTTPS URL.
   *
   * @param {string} candidate - Candidate URL string to validate.
   * @returns {boolean} `true` when the string parses as an `http:` or `https:` URL.
   */
  static isValidHttpUrl(candidate) {
    if (typeof candidate !== 'string' || candidate.trim().length === 0) {
      return false
    }

    try {
      const parsed = new URL(candidate.trim())
      return parsed.protocol === 'http:' || parsed.protocol === 'https:'
    } catch {
      return false
    }
  }

  /**
   * Determines whether this attachment carries a valid HTTP/HTTPS URL.
   *
   * @returns {boolean} `true` if `this.url` is a valid HTTP(S) URL.
   */
  isValidUrl() {
    return AttachmentModel.isValidHttpUrl(this.url)
  }

  /**
   * Serializes this attachment model back into a plain JSON-compatible object.
   *
   * @returns {AttachmentInit} Plain object representation of the attachment.
   */
  toJSON() {
    return {
      id: this.id,
      type: this.type,
      url: this.url,
      title: this.title,
      metadata: { ...this.metadata },
    }
  }

  /**
   * Hydrates an `AttachmentModel` (or subclass) instance from a plain JSON object or existing model.
   *
   * @param {AttachmentModel | AttachmentInit} raw - Raw attachment payload or existing instance.
   * @returns {AttachmentModel} Hydrated `AttachmentModel` instance.
   */
  static fromJSON(raw) {
    if (raw instanceof this) {
      return raw
    }
    return new this(raw)
  }
}
