/**
 * @fileoverview Typed-by-JSDoc HTTP client for the chat API.
 * @module api/chatApi
 */

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

/**
 * @typedef {object} BackendMessage
 * @property {'client' | 'bot'} author - Message author used by the backend.
 * @property {{ at: string, processing_id: string }} timestamp - Backend timestamp and turn ID.
 * @property {{ text: string, attachments: Array<Record<string, unknown>>, effects: string[], locationDiscover: string }} message_content - Message body and metadata.
 */

/**
 * @typedef {object} BackendQuickReply
 * @property {string} label - Text displayed on the quick-reply button.
 * @property {string} target - Dialogue node selected by the reply.
 */

/**
 * @typedef {object} ConversationHistory
 * @property {string} conversationId - Conversation identifier.
 * @property {string} nodeId - Current dialogue node.
 * @property {BackendQuickReply[]} quickReplies - Available reply choices.
 * @property {BackendMessage[]} messages - Stored conversation messages.
 */

/**
 * @typedef {object} SendMessageResponse
 * @property {string} conversationId - Conversation identifier.
 * @property {string} nodeId - Dialogue node selected by the backend.
 * @property {BackendQuickReply[]} quickReplies - Reply choices for the next turn.
 * @property {BackendMessage[]} messages - User message and bot response for this turn.
 */

/**
 * @typedef {object} SendMessageInput
 * @property {string} conversationId - Conversation identifier.
 * @property {string} message - User-entered text or selected quick-reply label.
 * @property {string} [targetNode] - Target node for a selected quick reply.
 */

/**
 * Error returned for failed chat API requests.
 */
export class ChatApiError extends Error {
  /**
   * Creates an API error with the associated HTTP status, when available.
   *
   * @param {string} message - Human-readable failure description.
   * @param {number} [status] - HTTP status code.
   */
  constructor(message, status) {
    super(message)
    this.name = 'ChatApiError'
    /** @type {number | undefined} */
    this.status = status
  }
}

/**
 * Checks whether a value is a non-null object.
 *
 * @param {unknown} value - Value to inspect.
 * @returns {value is Record<string, unknown>} Whether the value is an object record.
 */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Reads a JSON response and reports HTTP, network, and malformed-response errors.
 *
 * @param {string} path - API path including its `/api` prefix.
 * @param {RequestInit} [options] - Fetch request options.
 * @returns {Promise<Record<string, unknown>>} Parsed JSON response object.
 * @throws {ChatApiError} When the request or response is unsuccessful.
 */
async function requestJson(path, options) {
  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, options)
  } catch (error) {
    if (error instanceof Error) {
      throw new ChatApiError(`Unable to reach the chat service: ${error.message}`)
    }
    throw error
  }

  const text = await response.text()
  let payload
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      if (!response.ok) {
        throw new ChatApiError(`Chat service request failed (HTTP ${response.status}).`, response.status)
      }
      throw new ChatApiError('Chat service returned invalid JSON.', response.status)
    }
  }

  if (!response.ok) {
    const message =
      isRecord(payload) && typeof payload.error === 'string'
        ? payload.error
        : `Chat service request failed (HTTP ${response.status}).`
    throw new ChatApiError(message, response.status)
  }

  if (!isRecord(payload)) {
    throw new ChatApiError('Chat service returned an invalid response.', response.status)
  }
  return payload
}

/**
 * Validates quick replies returned by the backend.
 *
 * @param {unknown} value - Value to validate.
 * @returns {BackendQuickReply[]} Validated quick replies.
 * @throws {ChatApiError} When the value is not a valid quick-reply list.
 */
function readQuickReplies(value) {
  if (!Array.isArray(value)) {
    throw new ChatApiError('Chat service returned invalid quick replies.')
  }
  return value.map((reply) => {
    if (
      !isRecord(reply) ||
      typeof reply.label !== 'string' ||
      typeof reply.target !== 'string'
    ) {
      throw new ChatApiError('Chat service returned an invalid quick reply.')
    }
    return { label: reply.label, target: reply.target }
  })
}

/**
 * Converts a backend message to the frontend chat model's initialization shape.
 *
 * @param {BackendMessage} message - Message received from the backend.
 * @returns {import('../chatbox/models/MessageModel.js').MessageInit} Frontend-compatible message data.
 * @throws {ChatApiError} When the message does not match the API contract.
 */
export function mapBackendMessage(message) {
  if (
    !isRecord(message) ||
    (message.author !== 'client' && message.author !== 'bot') ||
    !isRecord(message.timestamp) ||
    typeof message.timestamp.at !== 'string' ||
    !isRecord(message.message_content) ||
    typeof message.message_content.text !== 'string' ||
    !Array.isArray(message.message_content.attachments) ||
    !Array.isArray(message.message_content.effects) ||
    !message.message_content.effects.every((effect) => typeof effect === 'string') ||
    typeof message.message_content.locationDiscover !== 'string'
  ) {
    throw new ChatApiError('Chat service returned an invalid message.')
  }

  return {
    sender: message.author === 'client' ? 'user' : 'bot',
    text: message.message_content.text,
    timestamp: message.timestamp.at,
    attachments: message.message_content.attachments,
    effects: message.message_content.effects,
    locationDiscover: message.message_content.locationDiscover,
  }
}

/**
 * Fetches conversation history and the current quick-reply choices.
 *
 * @param {string} conversationId - Conversation to load.
 * @returns {Promise<ConversationHistory>} Validated history response.
 * @throws {ChatApiError} When the request fails or the response is invalid.
 */
export async function getConversation(conversationId) {
  const query = new URLSearchParams({ conversationId })
  const payload = await requestJson(`/api/getmessages?${query}`)
  if (
    typeof payload.conversationId !== 'string' ||
    typeof payload.nodeId !== 'string' ||
    !Array.isArray(payload.messages)
  ) {
    throw new ChatApiError('Chat service returned invalid conversation history.')
  }

  payload.messages.forEach(mapBackendMessage)
  const quickReplies = readQuickReplies(payload.quickReplies)
  return {
    conversationId: payload.conversationId,
    nodeId: payload.nodeId,
    quickReplies,
    messages: payload.messages,
  }
}

/**
 * Sends a user turn, optionally targeting a selected quick-reply node.
 *
 * @param {SendMessageInput} input - Message and conversation details.
 * @returns {Promise<SendMessageResponse>} Validated turn response.
 * @throws {ChatApiError} When the request fails or the response is invalid.
 */
export async function sendChatMessage({ conversationId, message, targetNode }) {
  /** @type {SendMessageInput} */
  const body = { conversationId, message }
  if (targetNode !== undefined) {
    body.targetNode = targetNode
  }

  const payload = await requestJson('/api/sendmessage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (
    typeof payload.conversationId !== 'string' ||
    typeof payload.nodeId !== 'string' ||
    !Array.isArray(payload.messages)
  ) {
    throw new ChatApiError('Chat service returned an invalid send response.')
  }

  payload.messages.forEach(mapBackendMessage)
  return {
    conversationId: payload.conversationId,
    nodeId: payload.nodeId,
    quickReplies: readQuickReplies(payload.quickReplies),
    messages: payload.messages,
  }
}

/**
 * Clears a conversation on the backend.
 *
 * @param {string} conversationId - Conversation to clear.
 * @returns {Promise<{ conversationId: string, cleared: boolean }>} Clear confirmation.
 * @throws {ChatApiError} When the request fails or the response is invalid.
 */
export async function clearConversation(conversationId) {
  const query = new URLSearchParams({ conversationId })
  const payload = await requestJson(`/api/clearchat?${query}`, { method: 'DELETE' })
  if (payload.conversationId !== conversationId || payload.cleared !== true) {
    throw new ChatApiError('Chat service did not confirm clearing the conversation.')
  }
  return { conversationId, cleared: true }
}
