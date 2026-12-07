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

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('user', 'bot')),
      content TEXT NOT NULL,
      node_id TEXT,
      metadata_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS messages_conversation_id_id
      ON messages (conversation_id, id);
  `)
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
  return {
    id: row.id,
    conversationId: row.conversation_id,
    role: row.role,
    content: row.content,
    nodeId: row.node_id,
    createdAt: row.created_at,
    ...JSON.parse(row.metadata_json)
  }
}

function saveMessage(conversationId, role, content, nodeId, metadata) {
  const createdAt = new Date().toISOString()
  const result = run(
    `INSERT INTO messages
      (conversation_id, role, content, node_id, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    conversationId,
    role,
    content,
    nodeId,
    JSON.stringify(metadata),
    createdAt
  )

  return serializeMessage({
    id: Number(result.lastInsertRowid),
    conversation_id: conversationId,
    role,
    content,
    node_id: nodeId,
    metadata_json: JSON.stringify(metadata),
    created_at: createdAt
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
    const messages = [saveMessage(conversationId, 'user', message, null, {})]
    node.messages.forEach((botMessage, index) => {
      const metadata = {
        attachments: botMessage.attachments ?? [],
        effects: botMessage.effects ?? [],
        locationDiscover: botMessage.locationDiscover ?? ''
      }
      if (index === node.messages.length - 1) {
        metadata.quickReplies = node.quickReplies ?? []
      }
      messages.push(saveMessage(conversationId, 'bot', botMessage.text, nodeId, metadata))
    })

    run(
      'UPDATE conversations SET current_node = ?, updated_at = ? WHERE id = ?',
      nodeId,
      new Date().toISOString(),
      conversationId
    )

    return { conversationId, nodeId, messages }
  })
}

export function getMessages(conversationId) {
  initializeSchema()
  const rows = all(
    `SELECT id, conversation_id, role, content, node_id, metadata_json, created_at
     FROM messages
     WHERE conversation_id = ?
     ORDER BY id ASC`,
    conversationId
  )
  return rows.map(serializeMessage)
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
