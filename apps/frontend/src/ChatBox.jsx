/**
 * @fileoverview Main OOP React ES6 class component implementing the interactive ChatBox UI.
 */

import { Component, createRef } from 'react'
import './chatbox/ChatBox.css'
import Message from './chatbox/components/Message.jsx'
import QuickReplyBar from './chatbox/components/QuickReplyBar.jsx'
import ChatSession from './chatbox/models/ChatSession.js'

/**
 * @typedef {object} ChatBoxProps
 * @property {ChatSession} [session] - Optional externally managed `ChatSession` controller.
 * @property {Array<import('./chatbox/models/MessageModel.js').default | import('./chatbox/models/MessageModel.js').MessageInit | string>} [initialMessages] - Starting transcript messages.
 * @property {Array<import('./chatbox/models/QuickReplyModel.js').default | import('./chatbox/models/QuickReplyModel.js').QuickReplyInit>} [initialQuickReplies] - Starting quick-reply choices.
 * @property {boolean} [isTyping] - External typing indicator flag.
 * @property {string} [botName] - Display name for the chatbot character. Defaults to `'Chatbot'`.
 * @property {string} [userName] - Display name for the user. Defaults to `'You'`.
 * @property {string} [title] - Header title displayed inside the chat box. Defaults to `'Conversation'`.
 * @property {string} [placeholder] - Input placeholder text. Defaults to `'Type your message...'`.
 * @property {string} [emptyStateText] - Placeholder shown when no messages exist yet.
 * @property {boolean} [showReset] - Whether to render the session Reset button. Defaults to `true`.
 * @property {import('./chatbox/components/ComponentRegistry.js').default} [componentRegistry] - Optional custom `ComponentRegistry` for message attachments.
 * @property {(message: import('./chatbox/models/MessageModel.js').default) => void} [onSendMessage] - Fired when the user submits a text message.
 * @property {(reply: import('./chatbox/models/QuickReplyModel.js').default, message: import('./chatbox/models/MessageModel.js').default) => void} [onSelectQuickReply] - Fired when the user selects a quick reply.
 * @property {() => void} [onReset] - Fired when the user resets the conversation.
 * @property {() => void} [onSettingsClick] - Fired when the user opens app settings.
 * @property {(effects: string[], message: import('./chatbox/models/MessageModel.js').default) => void} [onEffectTrigger] - Fired when a newly added message carries `effects`.
 * @property {(locationSlug: string, message: import('./chatbox/models/MessageModel.js').default) => void} [onLocationDiscover] - Fired when a newly added message carries `locationDiscover`.
 */

/**
 * @typedef {object} ChatBoxState
 * @property {string} draftText - Current controlled text value inside the message input.
 * @property {import('./chatbox/models/MessageModel.js').default[]} messages - Active transcript messages.
 * @property {import('./chatbox/models/QuickReplyModel.js').default[]} quickReplies - Active quick-reply options.
 * @property {boolean} isTyping - Whether the typing indicator bubble is currently displayed.
 */

/**
 * Self-contained OOP React class component for viewing messages, attachments, quick replies, and sending turns.
 *
 * @augments {Component<ChatBoxProps, ChatBoxState>}
 */
export default class ChatBox extends Component {
  /**
   * Creates a new `ChatBox` component instance.
   *
   * @param {ChatBoxProps} props - Component properties.
   */
  constructor(props) {
    super(props)

    /** @type {ChatSession} */
    this.session =
      props.session instanceof ChatSession
        ? props.session
        : new ChatSession({
            initialMessages: props.initialMessages,
            initialQuickReplies: props.initialQuickReplies,
            isTyping: props.isTyping,
          })

    const initialSnapshot = this.session.getSnapshot()

    /** @type {Set<string>} */
    this.processedMessageIds = new Set(initialSnapshot.messages.map((msg) => msg.id))

    /** @type {(() => void) | null} */
    this.unsubscribeSession = null

    /** @type {import('react').RefObject<HTMLDivElement | null>} */
    this.transcriptEndRef = createRef()

    /** @type {import('react').RefObject<HTMLInputElement | null>} */
    this.inputRef = createRef()

    /** @type {import('react').RefObject<HTMLFormElement | null>} */
    this.composerRef = createRef()

    /** @type {boolean} */
    this.shouldRestoreInputFocus = false

    /** @type {ChatBoxState} */
    this.state = {
      draftText: '',
      messages: initialSnapshot.messages,
      quickReplies: initialSnapshot.quickReplies,
      isTyping: initialSnapshot.isTyping,
    }

    this.handleSessionUpdate = this.handleSessionUpdate.bind(this)
    this.handleInputChange = this.handleInputChange.bind(this)
    this.handleSubmit = this.handleSubmit.bind(this)
    this.handleQuickReplySelect = this.handleQuickReplySelect.bind(this)
    this.handleReset = this.handleReset.bind(this)
  }

  /**
   * Subscribes to `ChatSession` updates when mounted.
   *
   * @returns {void}
   */
  componentDidMount() {
    this.unsubscribeSession = this.session.subscribe(this.handleSessionUpdate)
  }

  /**
   * Captures whether focus was inside the composer before `isTyping` disables the input.
   *
   * @param {ChatBoxProps} _prevProps - Previous component props.
   * @param {ChatBoxState} prevState - Previous component state.
   * @returns {null} No snapshot value needed.
   */
  getSnapshotBeforeUpdate(_prevProps, prevState) {
    if (!prevState.isTyping && this.state.isTyping && typeof document !== 'undefined') {
      const active = document.activeElement
      if (
        active === this.inputRef.current ||
        (this.composerRef.current && this.composerRef.current.contains(active))
      ) {
        this.shouldRestoreInputFocus = true
      }
    }
    return null
  }

  /**
   * Synchronizes external prop changes (`isTyping`, `session`) and auto-scrolls on new transcript items.
   *
   * @param {ChatBoxProps} prevProps - Previous component props.
   * @param {ChatBoxState} prevState - Previous component state.
   * @returns {void}
   */
  componentDidUpdate(prevProps, prevState) {
    if (
      this.props.session instanceof ChatSession &&
      this.props.session !== prevProps.session &&
      this.props.session !== this.session
    ) {
      if (this.unsubscribeSession) {
        this.unsubscribeSession()
      }
      this.session = this.props.session
      const snapshot = this.session.getSnapshot()
      this.processedMessageIds = new Set(snapshot.messages.map((msg) => msg.id))
      this.unsubscribeSession = this.session.subscribe(this.handleSessionUpdate)
      this.setState({
        messages: snapshot.messages,
        quickReplies: snapshot.quickReplies,
        isTyping: snapshot.isTyping,
      })
      return
    }

    if (
      typeof this.props.isTyping === 'boolean' &&
      this.props.isTyping !== prevProps.isTyping
    ) {
      this.session.setTyping(this.props.isTyping)
    }

    if (
      this.state.messages.length !== prevState.messages.length ||
      this.state.isTyping !== prevState.isTyping
    ) {
      this.scrollToBottom()
    }

    if (prevState.isTyping && !this.state.isTyping && this.shouldRestoreInputFocus) {
      this.shouldRestoreInputFocus = false
      const active = typeof document !== 'undefined' ? document.activeElement : null
      const focusWasLost = !active || active === document.body || active === document.documentElement
      if (focusWasLost && this.inputRef.current && !this.inputRef.current.disabled) {
        this.inputRef.current.focus({ preventScroll: true })
      }
    }
  }

  /**
   * Cleans up the `ChatSession` subscription before unmounting.
   *
   * @returns {void}
   */
  componentWillUnmount() {
    if (this.unsubscribeSession) {
      this.unsubscribeSession()
      this.unsubscribeSession = null
    }
  }

  /**
   * Appends an incoming message (such as a bot reply) directly to the underlying `ChatSession`.
   *
   * @param {import('./chatbox/models/MessageModel.js').default | import('./chatbox/models/MessageModel.js').MessageInit | string} rawMessage - Message to append.
   * @returns {import('./chatbox/models/MessageModel.js').default} Appended `MessageModel` instance.
   */
  receiveMessage(rawMessage) {
    return this.session.addMessage(rawMessage)
  }

  /**
   * Handles snapshots emitted by `this.session`, updating React state and dispatching metadata callbacks.
   *
   * @param {import('./chatbox/models/ChatSession.js').ChatSessionSnapshot} snapshot - Latest session snapshot.
   * @returns {void}
   */
  handleSessionUpdate(snapshot) {
    const newlyAdded = []
    for (const msg of snapshot.messages) {
      if (!this.processedMessageIds.has(msg.id)) {
        this.processedMessageIds.add(msg.id)
        newlyAdded.push(msg)
      }
    }

    this.setState({
      messages: snapshot.messages,
      quickReplies: snapshot.quickReplies,
      isTyping: snapshot.isTyping,
    })

    for (const msg of newlyAdded) {
      if (msg.hasEffects() && typeof this.props.onEffectTrigger === 'function') {
        this.props.onEffectTrigger([...msg.effects], msg)
      }
      if (
        msg.hasLocationDiscover() &&
        typeof this.props.onLocationDiscover === 'function'
      ) {
        this.props.onLocationDiscover(msg.locationDiscover, msg)
      }
    }
  }

  /**
   * Scrolls the transcript sentinel element smoothly into view when available.
   *
   * @returns {void}
   */
  scrollToBottom() {
    const node = this.transcriptEndRef.current
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }

  /**
   * Updates `state.draftText` as the user types into the message input.
   *
   * @param {import('react').ChangeEvent<HTMLInputElement>} event - Input change event.
   * @returns {void}
   */
  handleInputChange(event) {
    this.setState({ draftText: event.target.value })
  }

  /**
   * Submits the current draft text as a user message when the composer form is submitted.
   *
   * @param {import('react').FormEvent<HTMLFormElement>} event - Form submit event.
   * @returns {void}
   */
  handleSubmit(event) {
    event.preventDefault()
    if (this.state.isTyping) {
      return
    }

    const created = this.session.sendUserMessage(this.state.draftText)
    if (!created) {
      return
    }

    this.setState({ draftText: '' })
    if (typeof this.props.onSendMessage === 'function') {
      this.props.onSendMessage(created)
    }
  }

  /**
   * Records a quick-reply selection in the session and invokes `props.onSelectQuickReply`.
   *
   * @param {import('./chatbox/models/QuickReplyModel.js').default} reply - Selected quick-reply option.
   * @returns {void}
   */
  handleQuickReplySelect(reply) {
    if (this.state.isTyping) {
      return
    }

    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      this.shouldRestoreInputFocus = true
    }

    const result = this.session.selectQuickReply(reply)
    if (typeof this.props.onSelectQuickReply === 'function') {
      this.props.onSelectQuickReply(result.reply, result.message)
    }
  }

  /**
   * Resets the conversation session back to its initial state and clears draft input.
   *
   * @returns {void}
   */
  handleReset() {
    this.processedMessageIds = new Set(
      this.session.initialMessages.map((msg) => msg.id)
    )
    this.session.reset()
    this.setState({ draftText: '' })
    if (typeof this.props.onReset === 'function') {
      this.props.onReset()
    }
  }

  /**
   * Resolves the display name of the bot character.
   *
   * @returns {string} Bot display name.
   */
  getBotName() {
    return typeof this.props.botName === 'string' && this.props.botName.trim().length > 0
      ? this.props.botName.trim()
      : 'Chatbot'
  }

  /**
   * Renders the complete interactive `ChatBox` container.
   *
   * @returns {import('react').ReactNode} ChatBox JSX hierarchy.
   */
  render() {
    const { messages, quickReplies, isTyping, draftText } = this.state
    const botName = this.getBotName()
    const title =
      typeof this.props.title === 'string' && this.props.title.trim().length > 0
        ? this.props.title.trim()
        : 'Conversation'
    const placeholder =
      typeof this.props.placeholder === 'string'
        ? this.props.placeholder
        : 'Type your message...'
    const emptyStateText =
      typeof this.props.emptyStateText === 'string'
        ? this.props.emptyStateText
        : 'No messages yet. Start the conversation below.'
    const showReset = this.props.showReset !== false
    const canSend = !isTyping && draftText.trim().length > 0

    return (
      <section className="chatbox" aria-label={title}>
        <header className="chatbox__header">
          <h2 className="chatbox__title">{title}</h2>
          {typeof this.props.onSettingsClick === 'function' ? (
            <button
              type="button"
              className="chatbox__header-btn"
              onClick={this.props.onSettingsClick}
            >
              Settings
            </button>
          ) : null}
          {showReset ? (
            <button
              type="button"
              className="chatbox__header-btn chatbox__reset-btn"
              onClick={this.handleReset}
            >
              Reset
            </button>
          ) : null}
        </header>

        <div
          className="chatbox__transcript"
          role="log"
          aria-live="polite"
          aria-label="Chat transcript"
        >
          {messages.length === 0 && !isTyping ? (
            <p className="chatbox__empty">{emptyStateText}</p>
          ) : null}

          {messages.map((msg) => (
            <Message
              key={msg.id}
              message={msg}
              botName={botName}
              userName={this.props.userName}
              componentRegistry={this.props.componentRegistry}
            />
          ))}

          {isTyping ? (
            <div 
              className="chatbox__typing"
              role="status"
              aria-live="polite">
              {`${botName} is typing`}
              <span className="chatbox__typing-dots" aria-hidden="true">
                <span className="chatbox__typing-dot">.</span>
                <span className="chatbox__typing-dot">.</span>
                <span className="chatbox__typing-dot">.</span>
              </span>
            </div>
          ) : null}

          <div ref={this.transcriptEndRef} aria-hidden="true" />
        </div>

        <QuickReplyBar
          quickReplies={quickReplies}
          disabled={isTyping}
          onSelect={this.handleQuickReplySelect}
        />

        <form ref={this.composerRef} className="chatbox__composer" onSubmit={this.handleSubmit}>
          <input
            ref={this.inputRef}
            type="text"
            className="chatbox__input"
            value={draftText}
            placeholder={placeholder}
            aria-label="Message input"
            disabled={isTyping}
            onChange={this.handleInputChange}
          />
          <button
            type="submit"
            className="chatbox__send-btn"
            disabled={!canSend}
          >
            Send
          </button>
        </form>
      </section>
    )
  }
}
