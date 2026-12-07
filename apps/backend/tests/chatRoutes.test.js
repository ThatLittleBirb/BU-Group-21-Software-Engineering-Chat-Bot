import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import app from '../src/app.js'
import { closeDatabase, initDatabase } from '../src/services/databaseService.js'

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
    expect(sent.body.messages.map(({ role }) => role)).toEqual(['user', 'bot', 'bot'])
    expect(sent.body.messages[1].content).toContain('Ahoy!')
    expect(sent.body.messages[2].quickReplies).toEqual([
      { label: 'Tell me about your ship.', target: 'ask_ship' },
      { label: 'What happened to you?', target: 'what_happened' },
      { label: "What's your favorite song?", target: 'ask_favorite_song' }
    ])

    const history = await request(app)
      .get('/api/getmessages')
      .query({ conversationId: 'conversation-1' })
    expect(history.status).toBe(200)
    expect(history.body.messages).toEqual(sent.body.messages)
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
    expect(sent.body.messages[1].attachments[0].type).toBe('img')
    expect(sent.body.messages[1].nodeId).toBe('ask_ship')
    expect(sent.body.messages.at(-1).quickReplies[0].target).toBe('what_happened')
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
    expect(history.body.messages).toEqual([])
  })

  it('uses the configured fallback for an unrecognized message', async () => {
    const sent = await request(app)
      .post('/api/sendmessage')
      .send({ conversationId: 'conversation-1', message: 'the moon is made of cheese' })

    expect(sent.status).toBe(200)
    expect(sent.body.nodeId).toBe('unknown_input')
    expect(sent.body.messages[1].content).toContain("I don't understand")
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
    expect(clearedHistory.body.messages).toEqual([])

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
