/**
 * @fileoverview Stateful OOP session controller managing chat transcript, quick replies, and listeners.
 */

import AttachmentFactory from './AttachmentFactory.js'
import MessageModel from './MessageModel.js'
import QuickReplyModel from './QuickReplyModel.js'

/**
 * @typedef {object} ChatSessionSnapshot
 * @property {MessageModel[]} messages - Shallow copy of current transcript messages.
 * @property {QuickReplyModel[]} quickReplies - Shallow copy of active quick-reply choices.
 * @property {boolean} isTyping - Whether the bot typing indicator is active.
 */

/**
 * @typedef {object} ChatSessionInit
 * @property {Array<MessageModel | import('./MessageModel.js').MessageInit | string>} [initialMessages] - Starting transcript messages.
 * @property {Array<QuickReplyModel | import('./QuickReplyModel.js').QuickReplyInit>} [initialQuickReplies] - Starting quick-reply options.
 * @property {boolean} [isTyping] - Initial typing indicator state.
 * @property {AttachmentFactory} [attachmentFactory] - Optional custom attachment factory.
 */

/**
 * @callback ChatSessionListener
 * @param {ChatSessionSnapshot} snapshot - Current immutable snapshot of session state.
 * @returns {void}
 */

/**
 * Encapsulates conversational transcript state, quick-reply selections, and observer subscriptions.
 */
export default class ChatSession {
  /**
   * Creates a new `ChatSession` instance.
   *
   * @param {ChatSessionInit} [init] - Optional initial messages, quick replies, and configuration.
   */
  constructor(init = {}) {
    const safeInit = init && typeof init === 'object' ? init : {}

    /** @type {AttachmentFactory} */
    this.attachmentFactory =
      safeInit.attachmentFactory instanceof AttachmentFactory
        ? safeInit.attachmentFactory
        : AttachmentFactory.getDefault()

    /** @type {MessageModel[]} */
    this.initialMessages = this.normalizeMessages(safeInit.initialMessages)

    /** @type {QuickReplyModel[]} */
    this.initialQuickReplies = this.normalizeQuickReplies(safeInit.initialQuickReplies)

    /** @type {MessageModel[]} */
    this.messages = [...this.initialMessages]

    /** @type {QuickReplyModel[]} */
    this.quickReplies = [...this.initialQuickReplies]

    /** @type {boolean} */
    this.isTyping = Boolean(safeInit.isTyping)

    /** @type {Set<ChatSessionListener>} */
    this.listeners = new Set()
  }

  /**
   * Normalizes an arbitrary array of message inputs into `MessageModel` instances.
   *
   * @param {Array<MessageModel | import('./MessageModel.js').MessageInit | string> | undefined} list - Raw message list.
   * @returns {MessageModel[]} Normalized `MessageModel` array.
   */
  normalizeMessages(list) {
    if (!Array.isArray(list)) {
      return []
    }
    return list.map((item) => MessageModel.fromJSON(item, this.attachmentFactory))
  }

  /**
   * Normalizes an arbitrary array of quick-reply inputs into `QuickReplyModel` instances.
   *
   * @param {Array<QuickReplyModel | import('./QuickReplyModel.js').QuickReplyInit> | undefined} list - Raw quick-reply list.
   * @returns {QuickReplyModel[]} Normalized `QuickReplyModel` array.
   */
  normalizeQuickReplies(list) {
    if (!Array.isArray(list)) {
      return []
    }
    return list.map((item) => QuickReplyModel.fromJSON(item))
  }

  /**
   * Returns a shallow copy of the current transcript messages.
   *
   * @returns {MessageModel[]} Array of `MessageModel` instances.
   */
  getMessages() {
    return [...this.messages]
  }

  /**
   * Returns a shallow copy of the active quick-reply choices.
   *
   * @returns {QuickReplyModel[]} Array of `QuickReplyModel` instances.
   */
  getQuickReplies() {
    return [...this.quickReplies]
  }

  /**
   * Returns whether the bot is currently marked as typing.
   *
   * @returns {boolean} `true` if typing indicator is active.
   */
  getIsTyping() {
    return this.isTyping
  }

  /**
   * Produces an immutable snapshot suitable for React component state synchronization.
   *
   * @returns {ChatSessionSnapshot} Current session snapshot.
   */
  getSnapshot() {
    return {
      messages: this.getMessages(),
      quickReplies: this.getQuickReplies(),
      isTyping: this.isTyping,
    }
  }

  /**
   * Appends a user or bot message to the transcript and notifies subscribers.
   *
   * @param {MessageModel | import('./MessageModel.js').MessageInit | string} rawMessage - Message to append.
   * @returns {MessageModel} The hydrated `MessageModel` appended to the session.
   */
  addMessage(rawMessage) {
    const model = MessageModel.fromJSON(rawMessage, this.attachmentFactory)
    this.messages = [...this.messages, model]
    this.notifyListeners()
    return model
  }

  /**
   * Appends a user-authored text message if `rawText` contains non-whitespace characters.
   *
   * @param {string} rawText - User input text from the chat composer.
   * @returns {MessageModel | null} Created user `MessageModel`, or `null` if input was blank.
   */
  sendUserMessage(rawText) {
    if (typeof rawText !== 'string') {
      return null
    }
    const trimmed = rawText.trim()
    if (trimmed.length === 0) {
      return null
    }

    const userMessage = new MessageModel(
      {
        sender: 'user',
        text: trimmed,
      },
      this.attachmentFactory
    )
    this.messages = [...this.messages, userMessage]
    this.notifyListeners()
    return userMessage
  }

  /**
   * Records a user's selection of a quick-reply chip as a user message in the transcript.
   *
   * @param {QuickReplyModel | import('./QuickReplyModel.js').QuickReplyInit} rawReply - Selected quick reply.
   * @returns {{ reply: QuickReplyModel, message: MessageModel }} Hydrated reply and appended user message.
   */
  selectQuickReply(rawReply) {
    const reply = QuickReplyModel.fromJSON(rawReply)
    const userMessage = new MessageModel(
      {
        sender: 'user',
        text: reply.label,
      },
      this.attachmentFactory
    )
    this.messages = [...this.messages, userMessage]
    this.notifyListeners()
    return { reply, message: userMessage }
  }

  /**
   * Replaces the active list of quick-reply options and notifies subscribers.
   *
   * @param {Array<QuickReplyModel | import('./QuickReplyModel.js').QuickReplyInit>} replies - Next quick replies.
   * @returns {QuickReplyModel[]} Updated quick-reply models.
   */
  setQuickReplies(replies) {
    this.quickReplies = this.normalizeQuickReplies(replies)
    this.notifyListeners()
    return this.getQuickReplies()
  }

  /**
   * Updates the typing indicator flag and notifies subscribers when changed.
   *
   * @param {boolean} flag - Next typing state.
   * @returns {void}
   */
  setTyping(flag) {
    const next = Boolean(flag)
    if (this.isTyping !== next) {
      this.isTyping = next
      this.notifyListeners()
    }
  }

  /**
   * Resets the transcript, quick replies, and typing flag back to the session's initial configuration.
   *
   * @returns {ChatSessionSnapshot} Restored initial session snapshot.
   */
  reset() {
    this.messages = [...this.initialMessages]
    this.quickReplies = [...this.initialQuickReplies]
    this.isTyping = false
    this.notifyListeners()
    return this.getSnapshot()
  }

  /**
   * Subscribes a listener function to session state changes.
   *
   * @param {ChatSessionListener} listener - Callback invoked with the latest `ChatSessionSnapshot`.
   * @returns {() => void} Unsubscribe cleanup function.
   */
  subscribe(listener) {
    if (typeof listener !== 'function') {
      throw new TypeError('ChatSession.subscribe requires a callback function.')
    }
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /**
   * Broadcasts the latest snapshot to all active subscribers.
   *
   * @returns {void}
   */
  notifyListeners() {
    const snapshot = this.getSnapshot()
    for (const listener of this.listeners) {
      listener(snapshot)
    }
  }
}
