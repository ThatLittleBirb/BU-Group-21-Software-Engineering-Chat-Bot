import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import { readFileSync } from 'node:fs'
import app from '../src/app.js'
import { closeDatabase, exec, initDatabase, run } from '../src/services/databaseService.js'

const greetings = JSON.parse(
  readFileSync(new URL('../blackbeard.json', import.meta.url), 'utf8')
).greetings

describe('chat API', () => {
  beforeEach(() => {
    initDatabase(':memory:')
  })

  afterEach(() => {
    closeDatabase()
  })

  it('matches a trigger phrase and stores the user and bot messages', async () => {
    const sent = await request(app)
      .post('/api/sendmessage')
      .send({ conversationId: 'conversation-1', message: 'Hello!' })

    expect(sent.status).toBe(200)
    expect(sent.body.nodeId).toBe('welcome')
    expect(sent.body.messages.map(({ author }) => author)).toEqual(['bot', 'client', 'bot'])
    expect(sent.body.messages[0].message_content.text).toBeTruthy()
    expect(sent.body.messages[1]).toMatchObject({
      author: 'client',
      timestamp: {
        at: expect.any(String),
        processing_id: '1'
      },
      message_content: {
        text: 'Hello!',
        attachments: [],
        effects: [],
        locationDiscover: ''
      }
    })
    expect(sent.body.messages[0].timestamp.processing_id).toBe('0')
    expect(sent.body.messages[1].timestamp.processing_id).toBe('1')
    expect(sent.body.messages[2].timestamp.processing_id).toBe('1')
    expect(sent.body.quickReplies).toEqual([
      { label: 'Tell me about your ship.', target: 'ask_ship' },
      { label: 'What happened to you?', target: 'what_happened' },
      { label: "What's your favorite song?", target: 'ask_favorite_song' }
    ])

    const history = await request(app)
      .get('/api/getmessages')
      .query({ conversationId: 'conversation-1' })
    expect(history.status).toBe(200)
    expect(history.body.messages).toEqual(sent.body.messages)
    expect(history.body.quickReplies).toEqual(sent.body.quickReplies)
  })

  it('creates one random greeting for a new conversation and keeps it in history', async () => {
    const firstHistory = await request(app)
      .get('/api/getmessages')
      .query({ conversationId: 'new-conversation' })
    const secondHistory = await request(app)
      .get('/api/getmessages')
      .query({ conversationId: 'new-conversation' })

    expect(firstHistory.status).toBe(200)
    expect(firstHistory.body.messages).toHaveLength(1)
    expect(firstHistory.body.messages[0].author).toBe('bot')
    expect(greetings).toContain(firstHistory.body.messages[0].message_content.text)
    expect(secondHistory.body.messages).toEqual(firstHistory.body.messages)
  })

  it('follows an available quick reply target and preserves message metadata', async () => {
    const sent = await request(app)
      .post('/api/sendmessage')
      .send({
        conversationId: 'conversation-1',
        message: 'Tell me about your ship.',
        targetNode: 'ask_ship'
      })

    expect(sent.status).toBe(200)
    expect(sent.body.nodeId).toBe('ask_ship')
    expect(sent.body.messages.map(({ author }) => author)).toEqual(['bot', 'client', 'bot'])
    expect(sent.body.messages[2].message_content.text).toBeTruthy()
    expect(sent.body.quickReplies[0].target).toBe('what_happened')

    const followup = await request(app)
      .post('/api/sendmessage')
      .send({
        conversationId: 'conversation-1',
        message: 'What happened to your ship?',
        targetNode: 'what_happened'
      })
    expect(followup.status).toBe(200)
    expect(followup.body.messages.every(
      ({ timestamp }) => timestamp.processing_id === '2'
    )).toBe(true)
  })

  it('rejects a quick reply that is not offered by the current node', async () => {
    const sent = await request(app)
      .post('/api/sendmessage')
      .send({
        conversationId: 'conversation-1',
        message: 'Where did you sail?',
        targetNode: 'where_did_you_sail'
      })

    expect(sent.status).toBe(400)
    expect(sent.body.error).toMatch(/quick reply/i)

    const history = await request(app)
      .get('/api/getmessages')
      .query({ conversationId: 'conversation-1' })
    expect(history.body.messages).toHaveLength(1)
    expect(history.body.messages[0].author).toBe('bot')
  })

  it('uses the configured fallback for an unrecognized message', async () => {
    const sent = await request(app)
      .post('/api/sendmessage')
      .send({ conversationId: 'conversation-1', message: 'the moon is made of cheese' })

    expect(sent.status).toBe(200)
    expect(sent.body.nodeId).toBe('unknown_input')
    expect(sent.body.messages[2].message_content.text).toContain("I don't understand")
  })

  it('clears only the selected chat and resets it to the start node', async () => {
    await request(app)
      .post('/api/sendmessage')
      .send({ conversationId: 'conversation-1', message: 'hello' })
    await request(app)
      .post('/api/sendmessage')
      .send({ conversationId: 'conversation-2', message: 'hello' })

    const cleared = await request(app)
      .delete('/api/clearchat')
      .query({ conversationId: 'conversation-1' })
    expect(cleared.status).toBe(200)
    expect(cleared.body).toEqual({ conversationId: 'conversation-1', cleared: true })

    const clearedHistory = await request(app)
      .get('/api/getmessages')
      .query({ conversationId: 'conversation-1' })
    expect(clearedHistory.body.messages).toHaveLength(1)
    expect(clearedHistory.body.messages[0].author).toBe('bot')

    const retainedHistory = await request(app)
      .get('/api/getmessages')
      .query({ conversationId: 'conversation-2' })
    expect(retainedHistory.body.messages).toHaveLength(3)

    const quickReplyAfterClear = await request(app)
      .post('/api/sendmessage')
      .send({
        conversationId: 'conversation-1',
        message: 'Tell me about your ship.',
        targetNode: 'ask_ship'
      })
    expect(quickReplyAfterClear.status).toBe(200)
    expect(quickReplyAfterClear.body.nodeId).toBe('ask_ship')
  })

  it('migrates existing message rows to the new message format', async () => {
    exec(`
      CREATE TABLE conversations (
        id TEXT PRIMARY KEY,
        current_node TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('user', 'bot')),
        content TEXT NOT NULL,
        node_id TEXT,
        metadata_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      INSERT INTO conversations (id, current_node, created_at, updated_at)
      VALUES ('legacy-chat', 'ask_ship', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    `)
    run(
      `INSERT INTO messages
        (conversation_id, role, content, node_id, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      'legacy-chat',
      'user',
      'hello',
      null,
      '{}',
      '2026-01-01T00:00:00.000Z'
    )
    run(
      `INSERT INTO messages
        (conversation_id, role, content, node_id, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      'legacy-chat',
      'bot',
      'Ahoy!',
      'welcome',
      JSON.stringify({
        attachments: [],
        effects: [],
        locationDiscover: ''
      }),
      '2026-01-01T00:00:01.000Z'
    )

    const history = await request(app)
      .get('/api/getmessages')
      .query({ conversationId: 'legacy-chat' })

    expect(history.status).toBe(200)
    expect(history.body.messages).toEqual([
      {
        author: 'client',
        timestamp: { at: '2026-01-01T00:00:00.000Z', processing_id: '1' },
        message_content: {
          text: 'hello',
          attachments: [],
          effects: [],
          locationDiscover: ''
        }
      },
      {
        author: 'bot',
        timestamp: { at: '2026-01-01T00:00:01.000Z', processing_id: '1' },
        message_content: {
          text: 'Ahoy!',
          attachments: [],
          effects: [],
          locationDiscover: ''
        }
      }
    ])
  })

  it('replaces already-asked quick replies with unasked topics and accepts them', async () => {
    await request(app).post('/api/sendmessage').send({
      conversationId: 'conversation-qr',
      message: 'Tell me about your ship.',
      targetNode: 'ask_ship'
    })

    const second = await request(app).post('/api/sendmessage').send({
      conversationId: 'conversation-qr',
      message: 'What happened to you?',
      targetNode: 'what_happened'
    })

    expect(second.status).toBe(200)
    const targets = second.body.quickReplies.map((r) => r.target)
    expect(targets).not.toContain('ask_ship')
    expect(targets).toHaveLength(3)
    expect(targets).toEqual(['ask_reputation', 'where_did_you_sail', 'ask_favorite_song'])

    const history = await request(app)
      .get('/api/getmessages')
      .query({ conversationId: 'conversation-qr' })
    expect(history.body.quickReplies).toEqual(second.body.quickReplies)

    const replacement = second.body.quickReplies[2]
    const third = await request(app).post('/api/sendmessage').send({
      conversationId: 'conversation-qr',
      message: replacement.label,
      targetNode: replacement.target
    })
    expect(third.status).toBe(200)
    expect(third.body.nodeId).toBe(replacement.target)
  })

  it('exhausts all unasked topics to an empty list and restores them after clearChat', async () => {
    let quickReplies = (
      await request(app).get('/api/getmessages').query({ conversationId: 'conversation-all' })
    ).body.quickReplies

    const visited = new Set()
    while (quickReplies.length > 0) {
      const next = quickReplies[0]
      expect(visited.has(next.target)).toBe(false)
      visited.add(next.target)

      const res = await request(app).post('/api/sendmessage').send({
        conversationId: 'conversation-all',
        message: next.label,
        targetNode: next.target
      })
      expect(res.status).toBe(200)
      quickReplies = res.body.quickReplies
    }

    expect(visited.size).toBe(22)
    expect(visited.has('ask_rum')).toBe(true)

    await request(app).delete('/api/clearchat').query({ conversationId: 'conversation-all' })
    const afterClear = await request(app)
      .get('/api/getmessages')
      .query({ conversationId: 'conversation-all' })
    expect(afterClear.body.quickReplies).toHaveLength(3)
  })

  it('validates required endpoint inputs', async () => {
    const sent = await request(app)
      .post('/api/sendmessage')
      .send({ conversationId: 'conversation-1', message: '  ' })
    const history = await request(app).get('/api/getmessages')
    const cleared = await request(app).delete('/api/clearchat')

    expect(sent.status).toBe(400)
    expect(history.status).toBe(400)
    expect(cleared.status).toBe(400)
  })
})
