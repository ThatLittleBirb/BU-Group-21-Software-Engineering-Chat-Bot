/**
 * @fileoverview Song/audio attachment model class extending `AttachmentModel`.
 */

import AttachmentModel from './AttachmentModel.js'

const SPOTIFY_RESOURCE_TYPES = new Set(['track', 'album', 'playlist', 'episode', 'show'])
const AUDIO_EXTENSION_PATTERN = /\.(mp3|wav|ogg|m4a|aac|flac|webm)(\?.*)?$/i

/**
 * @typedef {'spotify' | 'audio' | 'invalid'} SongMediaKind
 */

/**
 * @typedef {object} SongAttachmentInit
 * @property {string} [id] - Unique identifier for the attachment.
 * @property {string} [type] - Optional type discriminator (normalized to `'song'`).
 * @property {string} [url] - Spotify track/embed URL or direct audio file URL.
 * @property {string} [title] - Accessible title for the embedded player.
 * @property {Record<string, unknown>} [metadata] - Additional metadata fields.
 */

/**
 * Attachment model representing an embedded Spotify song or HTML5 audio clip (`type: 'song'`).
 *
 * @augments AttachmentModel
 */
export default class SongAttachment extends AttachmentModel {
  /**
   * Creates a new `SongAttachment` instance.
   *
   * @param {SongAttachmentInit} [init] - Initialization options for the song attachment.
   */
  constructor(init = {}) {
    const safeInit = init && typeof init === 'object' ? init : {}
    super({
      ...safeInit,
      type: 'song',
      title:
        typeof safeInit.title === 'string' && safeInit.title.trim().length > 0
          ? safeInit.title
          : 'Embedded song player',
    })
  }

  /**
   * Converts a Spotify public or embed URL into a canonical Spotify iframe embed URL.
   *
   * @param {string} rawUrl - Candidate Spotify URL.
   * @returns {string | null} Normalized `https://open.spotify.com/embed/...` URL, or `null` if not Spotify.
   */
  static normalizeSpotifyEmbedUrl(rawUrl) {
    if (!AttachmentModel.isValidHttpUrl(rawUrl)) {
      return null
    }

    const parsed = new URL(rawUrl.trim())
    const hostname = parsed.hostname.toLowerCase()
    if (hostname !== 'open.spotify.com' && hostname !== 'play.spotify.com') {
      return null
    }

    const segments = parsed.pathname
      .split('/')
      .filter((seg) => seg.length > 0 && !/^intl-[a-z-]+$/i.test(seg))

    if (segments[0] === 'embed' && segments.length >= 3 && SPOTIFY_RESOURCE_TYPES.has(segments[1])) {
      const embedUrl = new URL(`https://open.spotify.com/embed/${segments[1]}/${segments[2]}`)
      parsed.searchParams.forEach((value, key) => {
        embedUrl.searchParams.set(key, value)
      })
      return embedUrl.toString()
    }

    if (segments.length >= 2 && SPOTIFY_RESOURCE_TYPES.has(segments[0])) {
      const embedUrl = new URL(`https://open.spotify.com/embed/${segments[0]}/${segments[1]}`)
      parsed.searchParams.forEach((value, key) => {
        embedUrl.searchParams.set(key, value)
      })
      return embedUrl.toString()
    }

    return null
  }

  /**
   * Classifies whether the attachment URL is a Spotify embed, a direct audio stream, or invalid.
   *
   * @returns {SongMediaKind} Detected media playback kind.
   */
  getMediaKind() {
    if (!this.isValidUrl()) {
      return 'invalid'
    }

    if (SongAttachment.normalizeSpotifyEmbedUrl(this.url) !== null) {
      return 'spotify'
    }

    if (AUDIO_EXTENSION_PATTERN.test(this.url)) {
      return 'audio'
    }

    return 'invalid'
  }

  /**
   * Returns the playable URL for either the Spotify embed iframe or HTML5 `<audio>` element.
   *
   * @returns {string | null} Resolved embed/audio URL, or `null` when invalid.
   */
  getEmbedUrl() {
    const kind = this.getMediaKind()
    if (kind === 'spotify') {
      return SongAttachment.normalizeSpotifyEmbedUrl(this.url)
    }
    if (kind === 'audio') {
      return this.url
    }
    return null
  }

  /**
   * Hydrates a `SongAttachment` from a raw payload or existing instance.
   *
   * @param {SongAttachment | SongAttachmentInit} raw - Raw song payload or instance.
   * @returns {SongAttachment} Hydrated `SongAttachment`.
   */
  static fromJSON(raw) {
    if (raw instanceof SongAttachment) {
      return raw
    }
    return new SongAttachment(raw)
  }
}
