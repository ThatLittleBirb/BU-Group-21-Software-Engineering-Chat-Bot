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

const configPath = fileURLToPath(new URL('../../blackbeard.json', import.meta.url))
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'))

if (!config.nodes?.[config.startNode]) {
  throw new Error('blackbeard.json startNode must reference a configured node')
}

for (const [nodeId, node] of Object.entries(config.nodes)) {
  for (const reply of node.quickReplies ?? []) {
    if (!config.nodes[reply.target]) {
      throw new Error(`Quick reply in node "${nodeId}" has unknown target "${reply.target}"`)
    }
  }
}

if (!config.nodes[config.classifierConfig?.fallbackNode]) {
  throw new Error('blackbeard.json fallbackNode must reference a configured node')
}

if (
  !Array.isArray(config.greetings) ||
  config.greetings.length !== 5 ||
  config.greetings.some((greeting) => typeof greeting !== 'string' || !greeting.trim())
) {
  throw new Error('blackbeard.json must define exactly five non-empty greetings')
}

const excludedQuickReplyTargets = new Set([
  config.startNode,
  config.classifierConfig.fallbackNode,
  'ask_thanks'
])

const quickReplyByTarget = new Map()
for (const node of Object.values(config.nodes)) {
  for (const reply of node.quickReplies ?? []) {
    if (!quickReplyByTarget.has(reply.target)) quickReplyByTarget.set(reply.target, reply)
  }
}

const allQuickReplies = Object.entries(config.nodes)
  .filter(([id]) => !excludedQuickReplyTargets.has(id))
  .map(([id, node]) => {
    const existing = quickReplyByTarget.get(id)
    if (existing) return existing
    const phrase = node.triggerPhrases?.[0]?.trim()
    return phrase
      ? {
          label: `${phrase[0].toUpperCase()}${phrase.slice(1)}${phrase.endsWith('?') ? '' : '?'}`,
          target: id
        }
      : null
  })
  .filter(Boolean)

function getQuickReplies(conversationId, nodeId) {
  const visited = new Set(
    all(
      'SELECT DISTINCT node_id FROM messages WHERE conversation_id = ? AND node_id IS NOT NULL',
      conversationId
    ).map(({ node_id }) => node_id)
  )
  visited.add(nodeId)

  const base = config.nodes[nodeId]?.quickReplies ?? []
  const kept = base.filter((reply) => !visited.has(reply.target))
  const used = new Set([...visited, ...kept.map((reply) => reply.target)])
  const fillers = allQuickReplies
    .filter((reply) => !used.has(reply.target))
    .slice(0, base.length - kept.length)

  return [...kept, ...fillers]
}

/**
 * Error thrown when client chat input is invalid for the current conversation state.
 */
export class ChatInputError extends Error {}

/**
 * Ensures the `conversations` and `messages` tables and indexes exist,
 * migrating legacy `messages` schemas if needed.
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
  `)

  const columns = all('PRAGMA table_info(messages)').map(({ name }) => name)
  if (columns.length > 0 && !columns.includes('author')) {
    migrateMessagesTable()
  } else if (columns.length === 0) {
    createMessagesTable()
  }

  exec(`
    CREATE INDEX IF NOT EXISTS messages_conversation_id_id
      ON messages (conversation_id, id);
  `)
}

/**
 * Creates the `messages` table (or a temporary table with the same schema).
 *
 * @param {string} [tableName='messages'] - Name of the table to create.
 * @returns {void}
 */
function createMessagesTable(tableName = 'messages') {
  exec(`
    CREATE TABLE ${tableName} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      author TEXT NOT NULL CHECK (author IN ('client', 'bot')),
      timestamp_at TEXT NOT NULL,
      processing_id TEXT NOT NULL,
      message_content_json TEXT NOT NULL,
      node_id TEXT
    );
  `)
}

/**
 * Migrates rows from the legacy `messages` table schema to the current schema.
 *
 * @returns {void}
 */
function migrateMessagesTable() {
  inTransaction(() => {
    exec('ALTER TABLE messages RENAME TO messages_legacy')
    createMessagesTable()

    const oldMessages = all(`
      SELECT id, conversation_id, role, content, node_id, metadata_json, created_at
      FROM messages_legacy
      ORDER BY conversation_id, id
    `)

    const processingIds = new Map()
    for (const oldMessage of oldMessages) {
      if (oldMessage.role === 'user') {
        processingIds.set(
          oldMessage.conversation_id,
          (processingIds.get(oldMessage.conversation_id) ?? 0) + 1
        )
      } else if (!processingIds.has(oldMessage.conversation_id)) {
        processingIds.set(oldMessage.conversation_id, 1)
      }

      const metadata = JSON.parse(oldMessage.metadata_json)
      const messageContent = {
        text: oldMessage.content,
        attachments: metadata.attachments ?? [],
        effects: metadata.effects ?? [],
        locationDiscover: metadata.locationDiscover ?? ''
      }

      run(
        `INSERT INTO messages
          (id, conversation_id, author, timestamp_at, processing_id, message_content_json, node_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        oldMessage.id,
        oldMessage.conversation_id,
        oldMessage.role === 'user' ? 'client' : 'bot',
        oldMessage.created_at,
        String(processingIds.get(oldMessage.conversation_id)),
        JSON.stringify(messageContent),
        oldMessage.node_id
      )
    }

    exec('DROP TABLE messages_legacy')
  })
}

/**
 * Normalizes text for fuzzy matching by lowercasing, stripping punctuation,
 * and collapsing whitespace.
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
 *
 * @param {string} left - First string.
 * @param {string} right - Second string.
 * @returns {number} Similarity score between 0 (no match) and 1 (exact match).
 */
function similarity(left, right) {
  if (left === right) return 1
  if (!left || !right) return 0

  let previous = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i]
    for (let j = 1; j <= right.length; j += 1) {
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1)
      )
    }
    previous = current
  }

  return 1 - previous[right.length] / Math.max(left.length, right.length)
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

  return !ambiguous && bestScore >= config.classifierConfig.minConfidence
    ? bestNodeId
    : config.classifierConfig.fallbackNode
}

/**
 * Converts a database message row into the API response format.
 *
 * @param {Object} row - Database row from the `messages` table.
 * @param {'client' | 'bot'} row.author - Message author.
 * @param {string} row.timestamp_at - ISO-8601 timestamp.
 * @param {string} row.processing_id - Turn processing identifier.
 * @param {string} row.message_content_json - JSON-encoded message content.
 * @returns {SerializedMessage} Serialized message object.
 */
function serializeMessage(row) {
  const messageContent = JSON.parse(row.message_content_json)
  return {
    author: row.author,
    timestamp: {
      at: row.timestamp_at,
      processing_id: row.processing_id
    },
    message_content: messageContent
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

  const result = run(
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
    id: Number(result.lastInsertRowid),
    conversation_id: conversationId,
    author,
    timestamp_at: timestamp,
    processing_id: processingId,
    message_content_json: serializedContent,
    node_id: nodeId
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

  const firstMessage = get(
    'SELECT id FROM messages WHERE conversation_id = ? LIMIT 1',
    conversationId
  )
  if (firstMessage) {
    return null
  }

  const greeting = config.greetings[Math.floor(Math.random() * config.greetings.length)]
  return saveMessage(
    conversationId,
    'bot',
    '0',
    {
      text: greeting,
      attachments: [],
      effects: [],
      locationDiscover: ''
    },
    config.startNode
  )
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

    let nodeId
    if (targetNode !== undefined) {
      const allowedTargets = getQuickReplies(conversationId, conversation.current_node).map(
        (reply) => reply.target
      )
      if (!allowedTargets.includes(targetNode)) {
        throw new ChatInputError('That quick reply is not available in the current conversation')
      }
      nodeId = targetNode
    } else {
      nodeId = matchNode(message)
    }

    const node = config.nodes[nodeId]
    const nextProcessingId = get(
      `SELECT COALESCE(MAX(CAST(processing_id AS INTEGER)), 0) + 1 AS next_id
       FROM messages
       WHERE conversation_id = ?`,
      conversationId
    ).next_id
    const processingId = String(nextProcessingId)

    const messages = [
      ...(initialGreeting ? [initialGreeting] : []),
      saveMessage(conversationId, 'client', processingId, {
        text: message,
        attachments: [],
        effects: [],
        locationDiscover: ''
      })
    ]

    const botMessages =
      node.messages.length > 0
        ? [node.messages[Math.floor(Math.random() * node.messages.length)]]
        : []

    botMessages.forEach((botMessage) => {
      const messageContent = {
        text: botMessage.text,
        attachments: botMessage.attachments ?? [],
        effects: botMessage.effects ?? [],
        locationDiscover: botMessage.locationDiscover ?? ''
      }
      messages.push(saveMessage(conversationId, 'bot', processingId, messageContent, nodeId))
    })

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
      `SELECT id, conversation_id, author, timestamp_at, processing_id, message_content_json, node_id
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
    const timestamp = new Date().toISOString()
    run(
      `INSERT OR IGNORE INTO conversations (id, current_node, created_at, updated_at)
       VALUES (?, ?, ?, ?)`,
      conversationId,
      config.startNode,
      timestamp,
      timestamp
    )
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
