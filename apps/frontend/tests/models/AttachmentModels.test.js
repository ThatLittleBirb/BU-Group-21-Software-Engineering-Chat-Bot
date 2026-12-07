/**
 * @fileoverview Unit tests for `AttachmentModel`, its typed subclasses, and `AttachmentFactory`.
 */

import { describe, expect, it } from 'vitest'
import AttachmentFactory from '../../src/chatbox/models/AttachmentFactory.js'
import AttachmentModel from '../../src/chatbox/models/AttachmentModel.js'
import ImageAttachment from '../../src/chatbox/models/ImageAttachment.js'
import SongAttachment from '../../src/chatbox/models/SongAttachment.js'
import TextAttachment from '../../src/chatbox/models/TextAttachment.js'
import YoutubeAttachment from '../../src/chatbox/models/YoutubeAttachment.js'

describe('AttachmentModel', () => {
  it('assigns sensible defaults and auto-generates an id when omitted', () => {
    const attachment = new AttachmentModel()
    expect(attachment.id).toMatch(/^att-\d+$/)
    expect(attachment.type).toBe('unknown')
    expect(attachment.url).toBe('')
    expect(attachment.title).toBe('')
    expect(attachment.metadata).toEqual({})
    expect(attachment.isValidUrl()).toBe(false)
  })

  it('validates HTTP and HTTPS URLs and rejects unsafe or malformed schemes', () => {
    expect(AttachmentModel.isValidHttpUrl('https://example.com/file.png')).toBe(true)
    expect(AttachmentModel.isValidHttpUrl('http://localhost:3000/test')).toBe(true)
    expect(AttachmentModel.isValidHttpUrl('javascript:alert(1)')).toBe(false)
    expect(AttachmentModel.isValidHttpUrl('ftp://files.example.com/a.zip')).toBe(false)
    expect(AttachmentModel.isValidHttpUrl('not-a-url')).toBe(false)
    expect(AttachmentModel.isValidHttpUrl('')).toBe(false)
  })

  it('serializes cleanly via toJSON and preserves identity in fromJSON', () => {
    const original = new AttachmentModel({
      id: 'custom-1',
      type: '  CUSTOM ',
      url: ' https://example.com/doc ',
      title: ' Sample ',
      metadata: { year: 1718 },
    })

    expect(original.type).toBe('custom')
    expect(original.toJSON()).toEqual({
      id: 'custom-1',
      type: 'custom',
      url: 'https://example.com/doc',
      title: 'Sample',
      metadata: { year: 1718 },
    })
    expect(AttachmentModel.fromJSON(original)).toBe(original)
  })
})

describe('TextAttachment', () => {
  it('supports both content and text initialization keys', () => {
    const fromContent = new TextAttachment({ content: 'Ahoy there!' })
    const fromText = TextAttachment.fromJSON({ text: 'All hands on deck!' })
    const empty = new TextAttachment({ content: '   ' })

    expect(fromContent.type).toBe('text')
    expect(fromContent.content).toBe('Ahoy there!')
    expect(fromContent.hasContent()).toBe(true)
    expect(fromText.content).toBe('All hands on deck!')
    expect(empty.hasContent()).toBe(false)
    expect(fromContent.toJSON().content).toBe('Ahoy there!')
    expect(TextAttachment.fromJSON(fromContent)).toBe(fromContent)
  })
})

describe('ImageAttachment', () => {
  it('normalizes type to "img" and computes accessible alt text fallbacks', () => {
    const withExplicitAlt = new ImageAttachment({
      url: 'https://example.com/ship.jpg',
      alt: 'Queen Anne Revenge',
      caption: 'Captured in 1717',
    })
    expect(withExplicitAlt.type).toBe('img')
    expect(withExplicitAlt.alt).toBe('Queen Anne Revenge')
    expect(withExplicitAlt.caption).toBe('Captured in 1717')

    const withCaptionFallback = new ImageAttachment({
      url: 'https://example.com/ship.jpg',
      caption: 'Flagship illustration',
    })
    expect(withCaptionFallback.alt).toBe('Flagship illustration')

    const withDefaultAlt = ImageAttachment.fromJSON({
      url: 'https://example.com/ship.jpg',
    })
    expect(withDefaultAlt.alt).toBe('Chat image attachment')
    expect(ImageAttachment.fromJSON(withDefaultAlt)).toBe(withDefaultAlt)
  })
})

describe('SongAttachment', () => {
  it('preserves existing Spotify embed URLs from blackbeard.json', () => {
    const song = new SongAttachment({
      url: 'https://open.spotify.com/embed/track/1YFHInvslSeVXa91xNNSoQ?utm_source=generator',
    })
    expect(song.type).toBe('song')
    expect(song.getMediaKind()).toBe('spotify')
    expect(song.getEmbedUrl()).toBe(
      'https://open.spotify.com/embed/track/1YFHInvslSeVXa91xNNSoQ?utm_source=generator'
    )
  })

  it('converts standard and internationalized Spotify track/playlist URLs to embed URLs', () => {
    const track = new SongAttachment({
      url: 'https://open.spotify.com/track/1YFHInvslSeVXa91xNNSoQ',
    })
    const intlAlbum = new SongAttachment({
      url: 'https://open.spotify.com/intl-en/album/4aawyAB9vmqN3uQ7FjRGTy',
    })

    expect(track.getMediaKind()).toBe('spotify')
    expect(track.getEmbedUrl()).toBe(
      'https://open.spotify.com/embed/track/1YFHInvslSeVXa91xNNSoQ'
    )
    expect(intlAlbum.getEmbedUrl()).toBe(
      'https://open.spotify.com/embed/album/4aawyAB9vmqN3uQ7FjRGTy'
    )
  })

  it('detects direct HTML5 audio files and flags unsupported URLs as invalid', () => {
    const mp3 = new SongAttachment({
      url: 'https://cdn.example.com/audio/shanty.mp3?token=123',
      title: 'Sea Shanty',
    })
    const invalid = new SongAttachment({
      url: 'https://example.com/not-a-song-page',
    })

    expect(mp3.getMediaKind()).toBe('audio')
    expect(mp3.getEmbedUrl()).toBe('https://cdn.example.com/audio/shanty.mp3?token=123')
    expect(invalid.getMediaKind()).toBe('invalid')
    expect(invalid.getEmbedUrl()).toBeNull()
    expect(SongAttachment.fromJSON(mp3)).toBe(mp3)
  })
})

describe('YoutubeAttachment', () => {
  it.each([
    ['standard watch URL', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    [
      'watch URL with extra params',
      'https://www.youtube.com/watch?list=PL123&v=dQw4w9WgXcQ&t=30s',
      'dQw4w9WgXcQ',
    ],
    ['short youtu.be URL', 'https://youtu.be/dQw4w9WgXcQ?si=xyz', 'dQw4w9WgXcQ'],
    ['shorts URL', 'https://www.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['live URL', 'https://www.youtube.com/live/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['embed URL', 'https://www.youtube.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    [
      'nocookie embed URL',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
      'dQw4w9WgXcQ',
    ],
    ['raw 11-char video ID', 'dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
  ])('extracts video ID from %s', (_label, input, expectedId) => {
    const yt = new YoutubeAttachment({ url: input })
    expect(yt.getVideoId()).toBe(expectedId)
    expect(yt.getEmbedUrl()).toBe(`https://www.youtube-nocookie.com/embed/${expectedId}`)
  })

  it('supports initializing with an explicit videoId property', () => {
    const yt = YoutubeAttachment.fromJSON({ videoId: 'dQw4w9WgXcQ', title: 'History Clip' })
    expect(yt.getVideoId()).toBe('dQw4w9WgXcQ')
    expect(yt.title).toBe('History Clip')
    expect(YoutubeAttachment.fromJSON(yt)).toBe(yt)
  })

  it('returns null for non-YouTube domains or malformed video IDs', () => {
    expect(new YoutubeAttachment({ url: 'https://vimeo.com/123456789' }).getEmbedUrl()).toBeNull()
    expect(
      new YoutubeAttachment({ url: 'https://www.youtube.com/watch?v=too-short' }).getEmbedUrl()
    ).toBeNull()
    expect(new YoutubeAttachment({ url: 'not a url' }).getEmbedUrl()).toBeNull()
  })
})

describe('AttachmentFactory', () => {
  it('hydrates built-in attachment types into their respective subclasses', () => {
    const factory = AttachmentFactory.createDefault()

    expect(factory.create({ type: 'text', content: 'Hi' })).toBeInstanceOf(TextAttachment)
    expect(factory.create({ type: 'img', url: 'https://example.com/a.png' })).toBeInstanceOf(
      ImageAttachment
    )
    expect(factory.create({ type: 'song', url: 'https://example.com/a.mp3' })).toBeInstanceOf(
      SongAttachment
    )
    expect(
      factory.create({ type: 'youtube', url: 'https://youtu.be/dQw4w9WgXcQ' })
    ).toBeInstanceOf(YoutubeAttachment)
    expect(factory.create({ type: 'unknown_widget', url: 'https://example.com' })).toBeInstanceOf(
      AttachmentModel
    )
  })

  it('allows registering custom AttachmentModel subclasses and validates inputs', () => {
    /**
     * Custom map attachment model for testing factory extensibility.
     */
    class MapAttachment extends AttachmentModel {
      /**
       * Creates a `MapAttachment`.
       *
       * @param {Record<string, unknown>} init - Raw map data.
       */
      constructor(init = {}) {
        super({ ...init, type: 'map' })
      }
    }

    const factory = new AttachmentFactory()
    factory.register('map', MapAttachment)
    expect(factory.has('MAP')).toBe(true)

    const created = factory.create({ type: 'map', url: 'https://maps.example.com' })
    expect(created).toBeInstanceOf(MapAttachment)
    expect(factory.create(created)).toBe(created)

    expect(() => factory.register('', MapAttachment)).toThrow(TypeError)
    expect(() => factory.register('bad', /** @type {never} */ (null))).toThrow(TypeError)
  })
})
