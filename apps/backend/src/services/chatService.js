import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { all, exec, get, getDatabase, run } from './databaseService.js'

/**
 * @typedef {Object} QuickReply
 * @property {string} label - Display label for the quick reply button.
 * @property {string} target - Target node ID to transition to when selected.
 */

/**
 * @typedef {Object} MessageContent
 * @property {string} text - Message text body.
 * @property {Array<*>} attachments - Attached media or file descriptors.
 * @property {Array<*>} effects - UI or audio effects associated with the message.
 * @property {string} locationDiscover - Location discovery identifier, if any.
 */

/**
 * @typedef {Object} SerializedMessage
 * @property {'client' | 'bot'} author - Sender of the message.
 * @property {{ at: string, processing_id: string }} timestamp - Timestamp and turn identifier.
 * @property {MessageContent} message_content - Structured message payload.
 */

/**
 * @typedef {Object} SendMessageResult
 * @property {string} conversationId - Identifier of the conversation.
 * @property {string} nodeId - Resulting conversation node ID.
 * @property {QuickReply[]} quickReplies - Quick replies available at the resulting node.
 * @property {SerializedMessage[]} messages - Newly created client and bot messages.
 */

/**
 * @typedef {Object} GetMessagesResult
 * @property {string} nodeId - Current conversation node ID.
 * @property {QuickReply[]} quickReplies - Quick replies available at the current node.
 * @property {SerializedMessage[]} messages - Ordered list of messages in the conversation.
 */

/**
 * @typedef {Object} ClearChatResult
 * @property {string} conversationId - Identifier of the cleared conversation.
 * @property {boolean} cleared - Indicates the conversation was cleared.
 */

/**
 * Error thrown when client chat input is invalid for the current conversation state.
 */
export class ChatInputError extends Error { }

// ---------------------------------------------------------------------------
// Load and validate chatbot configuration (blackbeard.json)
// ---------------------------------------------------------------------------

const configPath = fileURLToPath(new URL('../../blackbeard.json', import.meta.url))
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'))

function validateConfig(cfg) {
  if (!cfg.nodes?.[cfg.startNode]) {
    throw new Error('blackbeard.json startNode must reference a configured node')
  }

  for (const [nodeId, node] of Object.entries(cfg.nodes)) {
    for (const reply of node.quickReplies ?? []) {
      if (!cfg.nodes[reply.target]) {
        throw new Error(`Quick reply in node "${nodeId}" has unknown target "${reply.target}"`)
      }
    }
  }

  if (!cfg.nodes[cfg.classifierConfig?.fallbackNode]) {
    throw new Error('blackbeard.json fallbackNode must reference a configured node')
  }

  const hasFiveGreetings =
    Array.isArray(cfg.greetings) &&
    cfg.greetings.length === 5 &&
    cfg.greetings.every((greeting) => typeof greeting === 'string' && greeting.trim())

  if (!hasFiveGreetings) {
    throw new Error('blackbeard.json must define exactly five non-empty greetings')
  }
}

/**
 * Builds a pool of quick replies for all topic nodes so we can suggest
 * unvisited topics when a node's default quick replies have already been used.
 *
 * @param {Object} cfg - Parsed blackbeard.json configuration.
 * @returns {QuickReply[]}
 */
function buildAllQuickReplies(cfg) {
  const excludedTargets = new Set([
    cfg.startNode,
    cfg.classifierConfig.fallbackNode,
    'ask_thanks'
  ])

  // Reuse existing quick-reply labels where possible.
  const existingByTarget = new Map()
  for (const node of Object.values(cfg.nodes)) {
    for (const reply of node.quickReplies ?? []) {
      if (!existingByTarget.has(reply.target)) {
        existingByTarget.set(reply.target, reply)
      }
    }
  }

  const replies = []
  for (const [id, node] of Object.entries(cfg.nodes)) {
    if (excludedTargets.has(id)) continue

    if (existingByTarget.has(id)) {
      replies.push(existingByTarget.get(id))
      continue
    }

    const phrase = node.triggerPhrases?.[0]?.trim()
    if (phrase) {
      const capitalized = phrase[0].toUpperCase() + phrase.slice(1)
      const label = phrase.endsWith('?') ? capitalized : `${capitalized}?`
      replies.push({ label, target: id })
    }
  }

  return replies
}

validateConfig(config)
const allQuickReplies = buildAllQuickReplies(config)

// ---------------------------------------------------------------------------
// Database schema & transaction helpers
// ---------------------------------------------------------------------------

/**
 * Ensures the `conversations` and `messages` tables and indexes exist.
 *
 * @returns {void}
 */
function initializeSchema() {
  exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      current_node TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      author TEXT NOT NULL CHECK (author IN ('client', 'bot')),
      timestamp_at TEXT NOT NULL,
      processing_id TEXT NOT NULL,
      message_content_json TEXT NOT NULL,
      node_id TEXT
    );

    CREATE INDEX IF NOT EXISTS messages_conversation_id_id
      ON messages (conversation_id, id);
  `)
}

/**
 * Executes a callback inside a SQLite transaction, committing on success
 * and rolling back on error.
 *
 * @template T
 * @param {() => T} callback - Function to execute within the transaction.
 * @returns {T} The return value of `callback`.
 */
function inTransaction(callback) {
  const db = getDatabase()
  db.exec('BEGIN')
  try {
    const result = callback()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

// ---------------------------------------------------------------------------
// Intent matching (fuzzy text matching against trigger phrases)
// ---------------------------------------------------------------------------

/**
 * Normalizes text for fuzzy matching by lowercasing, stripping punctuation,
 * and collapsing extra spaces.
 *
 * @param {string} text - Input text to normalize.
 * @returns {string} Normalized text.
 */
function normalizeText(text) {
  return text
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

/**
 * Computes normalized Levenshtein similarity between two strings in `[0, 1]`.
 * (1 = exact match, 0 = completely different).
 *
 * @param {string} left - First string.
 * @param {string} right - Second string.
 * @returns {number} Similarity score between 0 and 1.
 */
function similarity(left, right) {
  if (left === right) return 1
  if (!left || !right) return 0

  let previous = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i]
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1
      current[j] = Math.min(
        current[j - 1] + 1,      // insertion
        previous[j] + 1,         // deletion
        previous[j - 1] + cost   // substitution
      )
    }
    previous = current
  }

  const editDistance = previous[right.length]
  return 1 - editDistance / Math.max(left.length, right.length)
}

/**
 * Matches a user message against configured node trigger phrases.
 * Falls back to `classifierConfig.fallbackNode` when confidence is too low or tied.
 *
 * @param {string} message - Raw user message text.
 * @returns {string} Matched node ID or fallback node ID.
 */
function matchNode(message) {
  const normalizedMessage = normalizeText(message)
  let bestNodeId = null
  let bestScore = 0
  let ambiguous = false

  for (const [nodeId, node] of Object.entries(config.nodes)) {
    for (const phrase of node.triggerPhrases ?? []) {
      const score = similarity(normalizedMessage, normalizeText(phrase))
      if (score > bestScore) {
        bestNodeId = nodeId
        bestScore = score
        ambiguous = false
      } else if (score === bestScore && score > 0 && nodeId !== bestNodeId) {
        ambiguous = true
      }
    }
  }

  const meetsThreshold = !ambiguous && bestScore >= config.classifierConfig.minConfidence
  return meetsThreshold ? bestNodeId : config.classifierConfig.fallbackNode
}

// ---------------------------------------------------------------------------
// Message & quick-reply helpers
// ---------------------------------------------------------------------------

function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)]
}

function buildMessageContent(text, extras = {}) {
  return {
    text,
    attachments: extras.attachments ?? [],
    effects: extras.effects ?? [],
    locationDiscover: extras.locationDiscover ?? ''
  }
}

/**
 * Returns quick replies for `nodeId`, replacing any already-visited targets
 * with unvisited topics from `allQuickReplies`.
 *
 * @param {string} conversationId
 * @param {string} nodeId
 * @returns {QuickReply[]}
 */
function getQuickReplies(conversationId, nodeId) {
  const visitedRows = all(
    'SELECT DISTINCT node_id FROM messages WHERE conversation_id = ? AND node_id IS NOT NULL',
    conversationId
  )
  const visited = new Set(visitedRows.map(({ node_id }) => node_id))
  visited.add(nodeId)

  const baseReplies = config.nodes[nodeId]?.quickReplies ?? []
  const kept = baseReplies.filter((reply) => !visited.has(reply.target))

  // Fill any removed slots with other unvisited topics.
  const used = new Set([...visited, ...kept.map((reply) => reply.target)])
  const needed = baseReplies.length - kept.length
  const fillers = allQuickReplies
    .filter((reply) => !used.has(reply.target))
    .slice(0, needed)

  return [...kept, ...fillers]
}

/**
 * Converts a database message row into the API response format.
 *
 * @param {Object} row - Database row from the `messages` table.
 * @returns {SerializedMessage} Serialized message object.
 */
function serializeMessage(row) {
  return {
    author: row.author,
    timestamp: {
      at: row.timestamp_at,
      processing_id: row.processing_id
    },
    message_content: JSON.parse(row.message_content_json)
  }
}

/**
 * Persists a message to the `messages` table and returns its serialized form.
 *
 * @param {string} conversationId - Conversation identifier.
 * @param {'client' | 'bot'} author - Sender of the message.
 * @param {string} processingId - Turn processing identifier.
 * @param {MessageContent} messageContent - Structured message content.
 * @param {string | null} [nodeId=null] - Associated conversation node ID, if any.
 * @returns {SerializedMessage} Newly saved, serialized message.
 */
function saveMessage(conversationId, author, processingId, messageContent, nodeId = null) {
  const timestamp = new Date().toISOString()
  const serializedContent = JSON.stringify(messageContent)

  run(
    `INSERT INTO messages
      (conversation_id, author, timestamp_at, processing_id, message_content_json, node_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    conversationId,
    author,
    timestamp,
    processingId,
    serializedContent,
    nodeId
  )

  return serializeMessage({
    author,
    timestamp_at: timestamp,
    processing_id: processingId,
    message_content_json: serializedContent
  })
}

/**
 * Creates a conversation and saves its initial greeting if it has no messages yet.
 *
 * @param {string} conversationId - Conversation to initialize.
 * @returns {SerializedMessage | null} The new greeting, or `null` if already initialized.
 */
function ensureInitialGreeting(conversationId) {
  const timestamp = new Date().toISOString()
  run(
    `INSERT OR IGNORE INTO conversations (id, current_node, created_at, updated_at)
     VALUES (?, ?, ?, ?)`,
    conversationId,
    config.startNode,
    timestamp,
    timestamp
  )

  const existing = get(
    'SELECT id FROM messages WHERE conversation_id = ? LIMIT 1',
    conversationId
  )
  if (existing) {
    return null
  }

  const greeting = pickRandom(config.greetings)
  return saveMessage(
    conversationId,
    'bot',
    '0',
    buildMessageContent(greeting),
    config.startNode
  )
}

/**
 * Determines the next node ID either from a validated quick-reply selection
 * or by matching the user's message against trigger phrases.
 */
function resolveNextNode(conversationId, currentNode, message, targetNode) {
  if (targetNode === undefined) {
    return matchNode(message)
  }

  const allowedTargets = getQuickReplies(conversationId, currentNode).map(
    (reply) => reply.target
  )
  if (!allowedTargets.includes(targetNode)) {
    throw new ChatInputError('That quick reply is not available in the current conversation')
  }

  return targetNode
}

// ---------------------------------------------------------------------------
// Public service functions
// ---------------------------------------------------------------------------

/**
 * Processes an incoming user message or quick-reply selection, persists the
 * client and bot messages, and advances the conversation's current node.
 *
 * @param {Object} params - Message parameters.
 * @param {string} params.conversationId - Conversation identifier.
 * @param {string} params.message - User message text.
 * @param {string} [params.targetNode] - Optional quick-reply target node ID.
 * @returns {SendMessageResult} Updated node state, quick replies, and new messages.
 * @throws {ChatInputError} If `targetNode` is not an allowed quick reply for the current node.
 */
export function sendMessage({ conversationId, message, targetNode }) {
  initializeSchema()

  return inTransaction(() => {
    const initialGreeting = ensureInitialGreeting(conversationId)
    const conversation = get(
      'SELECT current_node FROM conversations WHERE id = ?',
      conversationId
    )

    const nodeId = resolveNextNode(conversationId, conversation.current_node, message, targetNode)
    const node = config.nodes[nodeId]

    const { next_id } = get(
      `SELECT COALESCE(MAX(CAST(processing_id AS INTEGER)), 0) + 1 AS next_id
       FROM messages
       WHERE conversation_id = ?`,
      conversationId
    )
    const processingId = String(next_id)

    const messages = []
    if (initialGreeting) {
      messages.push(initialGreeting)
    }

    messages.push(
      saveMessage(conversationId, 'client', processingId, buildMessageContent(message))
    )

    if (node.messages.length > 0) {
      const botReply = pickRandom(node.messages)
      messages.push(
        saveMessage(
          conversationId,
          'bot',
          processingId,
          buildMessageContent(botReply.text, botReply),
          nodeId
        )
      )
    }

    run(
      'UPDATE conversations SET current_node = ?, updated_at = ? WHERE id = ?',
      nodeId,
      new Date().toISOString(),
      conversationId
    )

    return {
      conversationId,
      nodeId,
      quickReplies: getQuickReplies(conversationId, nodeId),
      messages
    }
  })
}

/**
 * Retrieves the current node, available quick replies, and ordered message
 * history for a conversation.
 *
 * @param {string} conversationId - Conversation identifier.
 * @returns {GetMessagesResult} Current conversation state and messages.
 */
export function getMessages(conversationId) {
  initializeSchema()

  return inTransaction(() => {
    ensureInitialGreeting(conversationId)
    const conversation = get(
      'SELECT current_node FROM conversations WHERE id = ?',
      conversationId
    )
    const nodeId = conversation?.current_node ?? config.startNode

    const rows = all(
      `SELECT author, timestamp_at, processing_id, message_content_json
       FROM messages
       WHERE conversation_id = ?
       ORDER BY id ASC`,
      conversationId
    )

    return {
      nodeId,
      quickReplies: getQuickReplies(conversationId, nodeId),
      messages: rows.map(serializeMessage)
    }
  })
}

/**
 * Deletes all messages for a conversation and resets its current node to `startNode`.
 *
 * @param {string} conversationId - Conversation identifier.
 * @returns {ClearChatResult} Confirmation that the conversation was cleared.
 */
export function clearChat(conversationId) {
  initializeSchema()

  return inTransaction(() => {
    run('DELETE FROM messages WHERE conversation_id = ?', conversationId)
    run(
      'UPDATE conversations SET current_node = ?, updated_at = ? WHERE id = ?',
      config.startNode,
      new Date().toISOString(),
      conversationId
    )
    ensureInitialGreeting(conversationId)

    return { conversationId, cleared: true }
  })
}
