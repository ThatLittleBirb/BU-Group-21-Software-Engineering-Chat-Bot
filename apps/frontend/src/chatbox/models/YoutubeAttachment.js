/**
 * @fileoverview YouTube video attachment model class extending `AttachmentModel`.
 */

import AttachmentModel from './AttachmentModel.js'

const YOUTUBE_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
])

/**
 * @typedef {object} YoutubeAttachmentInit
 * @property {string} [id] - Unique identifier for the attachment.
 * @property {string} [type] - Optional type discriminator (normalized to `'youtube'`).
 * @property {string} [url] - YouTube watch, share, shorts, or embed URL.
 * @property {string} [videoId] - Optional explicit 11-character YouTube video ID.
 * @property {string} [title] - Accessible iframe title for screen readers.
 * @property {Record<string, unknown>} [metadata] - Additional metadata fields.
 */

/**
 * Attachment model representing an embedded YouTube video (`type: 'youtube'`).
 *
 * @augments AttachmentModel
 */
export default class YoutubeAttachment extends AttachmentModel {
  /**
   * Creates a new `YoutubeAttachment` instance.
   *
   * @param {YoutubeAttachmentInit} [init] - Initialization options for the YouTube attachment.
   */
  constructor(init = {}) {
    const safeInit = init && typeof init === 'object' ? init : {}
    const resolvedUrl =
      typeof safeInit.url === 'string' && safeInit.url.trim().length > 0
        ? safeInit.url.trim()
        : typeof safeInit.videoId === 'string' && YOUTUBE_ID_PATTERN.test(safeInit.videoId.trim())
          ? `https://www.youtube.com/watch?v=${safeInit.videoId.trim()}`
          : ''

    super({
      ...safeInit,
      type: 'youtube',
      url: resolvedUrl,
      title:
        typeof safeInit.title === 'string' && safeInit.title.trim().length > 0
          ? safeInit.title
          : 'Embedded YouTube video',
    })
  }

  /**
   * Extracts a canonical 11-character YouTube video ID from supported URL formats or a raw ID.
   *
   * Supported formats:
   * - `https://www.youtube.com/watch?v=VIDEO_ID`
   * - `https://youtu.be/VIDEO_ID`
   * - `https://www.youtube.com/embed/VIDEO_ID`
   * - `https://www.youtube-nocookie.com/embed/VIDEO_ID`
   * - `https://www.youtube.com/shorts/VIDEO_ID`
   * - `https://www.youtube.com/live/VIDEO_ID`
   *
   * @param {string} input - Candidate YouTube URL or 11-character video ID.
   * @returns {string | null} Extracted 11-character video ID, or `null` if invalid.
   */
  static extractVideoId(input) {
    if (typeof input !== 'string') {
      return null
    }

    const trimmed = input.trim()
    if (YOUTUBE_ID_PATTERN.test(trimmed)) {
      return trimmed
    }

    if (!AttachmentModel.isValidHttpUrl(trimmed)) {
      return null
    }

    const parsed = new URL(trimmed)
    const host = parsed.hostname.toLowerCase()

    if (host === 'youtu.be' || host === 'www.youtu.be') {
      const candidate = parsed.pathname.split('/').filter(Boolean)[0] || ''
      return YOUTUBE_ID_PATTERN.test(candidate) ? candidate : null
    }

    if (!YOUTUBE_HOSTS.has(host)) {
      return null
    }

    const segments = parsed.pathname.split('/').filter(Boolean)
    if (parsed.pathname === '/watch') {
      const vParam = parsed.searchParams.get('v') || ''
      return YOUTUBE_ID_PATTERN.test(vParam) ? vParam : null
    }

    if (
      segments.length >= 2 &&
      (segments[0] === 'embed' ||
        segments[0] === 'shorts' ||
        segments[0] === 'live' ||
        segments[0] === 'v')
    ) {
      const candidate = segments[1]
      return YOUTUBE_ID_PATTERN.test(candidate) ? candidate : null
    }

    return null
  }

  /**
   * Extracts the YouTube video ID for this attachment instance.
   *
   * @returns {string | null} 11-character video ID, or `null` if the URL is invalid.
   */
  getVideoId() {
    return YoutubeAttachment.extractVideoId(this.url)
  }

  /**
   * Builds a privacy-enhanced YouTube embed URL suitable for an `<iframe>` `src` attribute.
   *
   * @returns {string | null} `https://www.youtube-nocookie.com/embed/<id>` URL, or `null` when invalid.
   */
  getEmbedUrl() {
    const videoId = this.getVideoId()
    if (!videoId) {
      return null
    }
    return `https://www.youtube-nocookie.com/embed/${videoId}`
  }

  /**
   * Hydrates a `YoutubeAttachment` from a raw payload or existing instance.
   *
   * @param {YoutubeAttachment | YoutubeAttachmentInit} raw - Raw YouTube payload or instance.
   * @returns {YoutubeAttachment} Hydrated `YoutubeAttachment`.
   */
  static fromJSON(raw) {
    if (raw instanceof YoutubeAttachment) {
      return raw
    }
    return new YoutubeAttachment(raw)
  }
}
