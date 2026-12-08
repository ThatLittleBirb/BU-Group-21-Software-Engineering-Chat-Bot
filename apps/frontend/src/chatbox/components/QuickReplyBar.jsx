/**
 * @fileoverview React ES6 class component rendering interactive quick-reply choice chips.
 */

import { Component } from 'react'
import QuickReplyModel from '../models/QuickReplyModel.js'

/**
 * @typedef {object} QuickReplyBarProps
 * @property {Array<QuickReplyModel | import('../models/QuickReplyModel.js').QuickReplyInit>} quickReplies - Quick-reply options to display.
 * @property {(reply: QuickReplyModel) => void} [onSelect] - Callback fired when a quick-reply button is clicked.
 * @property {boolean} [disabled] - Whether quick-reply buttons are temporarily disabled.
 */

/**
 * Renders a row of clickable quick-reply conversational choices inside `ChatBox`.
 *
 * @augments {Component<QuickReplyBarProps>}
 */
export default class QuickReplyBar extends Component {
  /**
   * Creates a new `QuickReplyBar` instance.
   *
   * @param {QuickReplyBarProps} props - Component properties.
   */
  constructor(props) {
    super(props)
  }

  /**
   * Normalizes `props.quickReplies` into `QuickReplyModel` instances.
   *
   * @returns {QuickReplyModel[]} Normalized quick-reply list.
   */
  getNormalizedReplies() {
    if (!Array.isArray(this.props.quickReplies)) {
      return []
    }
    return this.props.quickReplies.map((item) => QuickReplyModel.fromJSON(item))
  }

  /**
   * Invokes `props.onSelect` when a quick-reply chip is activated.
   *
   * @param {QuickReplyModel} reply - Selected quick-reply model.
   * @returns {void}
   */
  handleClick(reply) {
    if (this.props.disabled) {
      return
    }
    if (typeof this.props.onSelect === 'function') {
      this.props.onSelect(reply)
    }
  }

  /**
   * Renders the quick-reply toolbar, or `null` when no quick replies are available.
   *
   * @returns {import('react').ReactNode} Quick-reply chip bar JSX or `null`.
   */
  render() {
    const replies = this.getNormalizedReplies()
    if (replies.length === 0) {
      return null
    }

    return (
      <div
        className="chatbox__quick-replies"
        role="group"
        aria-label="Suggested replies"
      >
        {replies.map((reply) => (
          <button
            key={reply.id}
            type="button"
            className="chatbox__quick-reply-btn"
            disabled={Boolean(this.props.disabled)}
            data-target={reply.target || undefined}
            onClick={() => this.handleClick(reply)}
          >
            {reply.label}
          </button>
        ))}
      </div>
    )
  }
}
