/**
 * @fileoverview OOP model class representing a quick-reply conversational option.
 */

let quickReplyCounter = 0

/**
 * Generates a unique fallback identifier for a `QuickReplyModel` instance.
 *
 * @returns {string} Generated quick-reply identifier.
 */
function createQuickReplyId() {
  quickReplyCounter += 1
  return `qr-${quickReplyCounter}`
}

/**
 * @typedef {object} QuickReplyInit
 * @property {string} [id] - Optional explicit identifier for the quick reply.
 * @property {string} label - Button text presented to the user.
 * @property {string} [target] - Target dialogue node ID (e.g. `'ask_ship'`).
 */

/**
 * Represents an interactive quick-reply choice button within the chat interface.
 */
export default class QuickReplyModel {
  /**
   * Creates a new `QuickReplyModel` instance.
   *
   * @param {QuickReplyInit} init - Quick-reply configuration object.
   */
  constructor(init) {
    const safeInit = init && typeof init === 'object' ? init : { label: '' }
    const label = typeof safeInit.label === 'string' ? safeInit.label.trim() : ''
    if (!label) {
      throw new TypeError('QuickReplyModel requires a non-empty label string.')
    }

    /** @type {string} */
    this.id =
      typeof safeInit.id === 'string' && safeInit.id.trim().length > 0
        ? safeInit.id.trim()
        : createQuickReplyId()

    /** @type {string} */
    this.label = label

    /** @type {string} */
    this.target = typeof safeInit.target === 'string' ? safeInit.target.trim() : ''
  }

  /**
   * Serializes the quick reply into a plain JSON-compatible object.
   *
   * @returns {QuickReplyInit} Serialized quick-reply payload.
   */
  toJSON() {
    return {
      id: this.id,
      label: this.label,
      target: this.target,
    }
  }

  /**
   * Hydrates a `QuickReplyModel` from a raw payload or existing instance.
   *
   * @param {QuickReplyModel | QuickReplyInit} raw - Raw quick-reply object or existing instance.
   * @returns {QuickReplyModel} Hydrated `QuickReplyModel`.
   */
  static fromJSON(raw) {
    if (raw instanceof QuickReplyModel) {
      return raw
    }
    return new QuickReplyModel(raw)
  }
}
