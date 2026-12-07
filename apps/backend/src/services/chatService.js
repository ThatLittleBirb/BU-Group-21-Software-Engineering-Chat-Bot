import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { all, exec, get, getDatabase, run } from './databaseService.js'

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

export class ChatInputError extends Error {}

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

function normalizeText(text) {
  return text.toLocaleLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().replace(/\s+/g, ' ')
}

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

function saveMessage(conversationId, author, processingId, messageContent, nodeId = null) {
  const timestamp = new Date().toISOString()
  const result = run(
    `INSERT INTO messages
      (conversation_id, author, timestamp_at, processing_id, message_content_json, node_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    conversationId,
    author,
    timestamp,
    processingId,
    JSON.stringify(messageContent),
    nodeId,
  )

  return serializeMessage({
    id: Number(result.lastInsertRowid),
    conversation_id: conversationId,
    author,
    timestamp_at: timestamp,
    processing_id: processingId,
    message_content_json: JSON.stringify(messageContent),
    node_id: nodeId,
  })
}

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

export function sendMessage({ conversationId, message, targetNode }) {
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

    const conversation = get('SELECT current_node FROM conversations WHERE id = ?', conversationId)
    let nodeId
    if (targetNode !== undefined) {
      const currentNode = config.nodes[conversation.current_node]
      const allowedTargets = (currentNode.quickReplies ?? []).map((reply) => reply.target)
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
      saveMessage(conversationId, 'client', processingId, {
        text: message,
        attachments: [],
        effects: [],
        locationDiscover: ''
      })
    ]
    node.messages.forEach((botMessage, index) => {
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

    return { conversationId, nodeId, quickReplies: node.quickReplies ?? [], messages }
  })
}

export function getMessages(conversationId) {
  initializeSchema()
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
    quickReplies: config.nodes[nodeId]?.quickReplies ?? [],
    messages: rows.map(serializeMessage)
  }
}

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
    return { conversationId, cleared: true }
  })
}
