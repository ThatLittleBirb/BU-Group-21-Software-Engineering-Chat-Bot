/**
 * @fileoverview Validates the structure of blackbeard.json.
 */

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../blackbeard.json')
const raw = readFileSync(file, 'utf8')

describe('blackbeard.json', () => {
  it('is valid JSON', () => {
    expect(() => JSON.parse(raw)).not.toThrow()
  })

  const data = JSON.parse(raw)
  const nodes = data.nodes ?? {}
  const ids = Object.keys(nodes)

  it('has valid classifierConfig', () => {
    const c = data.classifierConfig
    expect(typeof c.minConfidence).toBe('number')
    expect(c.minConfidence).toBeGreaterThanOrEqual(0)
    expect(c.minConfidence).toBeLessThanOrEqual(1)
    expect(nodes).toHaveProperty(c.fallbackNode)
  })

  it('has a startNode that exists', () => {
    expect(nodes).toHaveProperty(data.startNode)
  })

  it('has five non-empty greetings', () => {
    expect(data.greetings).toHaveLength(5)
    data.greetings.forEach((greeting) => {
      expect(typeof greeting).toBe('string')
      expect(greeting.trim()).not.toBe('')
    })
  })

  it('has at least one node', () => {
    expect(ids.length).toBeGreaterThan(0)
  })

  describe.each(ids)('node "%s"', (id) => {
    const node = nodes[id]

    it('has an intent string', () => {
      expect(typeof node.intent).toBe('string')
      expect(node.intent.length).toBeGreaterThan(0)
    })

    it('has string triggerPhrases', () => {
      expect(Array.isArray(node.triggerPhrases)).toBe(true)
      node.triggerPhrases.forEach((p) => expect(typeof p).toBe('string'))
    })

    it('has well-formed messages', () => {
      expect(Array.isArray(node.messages)).toBe(true)
      expect(node.messages.length).toBeGreaterThan(0)
      for (const m of node.messages) {
        expect(typeof m.text).toBe('string')
        expect(m.text.length).toBeGreaterThan(0)
        if ('attachments' in m) expect(Array.isArray(m.attachments)).toBe(true)
        if ('effects' in m) expect(Array.isArray(m.effects)).toBe(true)
        if ('locationDiscover' in m) expect(typeof m.locationDiscover).toBe('string')
      }
    })

    it('has quickReplies pointing to existing nodes', () => {
      const replies = node.quickReplies ?? []
      expect(Array.isArray(replies)).toBe(true)
      for (const r of replies) {
        expect(typeof r.label).toBe('string')
        expect(r.label.length).toBeGreaterThan(0)
        expect(nodes).toHaveProperty(r.target)
      }
    })
  })
})
