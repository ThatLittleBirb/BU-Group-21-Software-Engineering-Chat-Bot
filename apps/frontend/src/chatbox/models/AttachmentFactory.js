/**
 * @fileoverview Registry-backed factory class for creating typed `AttachmentModel` subclasses.
 */

import AttachmentModel from './AttachmentModel.js'
import ImageAttachment from './ImageAttachment.js'
import SongAttachment from './SongAttachment.js'
import TextAttachment from './TextAttachment.js'
import YoutubeAttachment from './YoutubeAttachment.js'

/**
 * @typedef {typeof AttachmentModel} AttachmentModelConstructor
 */

/** @type {AttachmentFactory | null} */
let sharedDefaultFactory = null

/**
 * OOP factory and registry mapping attachment `type` strings to `AttachmentModel` constructors.
 */
export default class AttachmentFactory {
  /**
   * Creates a new `AttachmentFactory` instance.
   *
   * @param {Record<string, AttachmentModelConstructor>} [initialHandlers] - Optional map of type keys to model classes.
   */
  constructor(initialHandlers = {}) {
    /** @type {Map<string, AttachmentModelConstructor>} */
    this.registry = new Map()

    if (initialHandlers && typeof initialHandlers === 'object') {
      for (const [type, ModelClass] of Object.entries(initialHandlers)) {
        this.register(type, ModelClass)
      }
    }
  }

  /**
   * Normalizes an attachment type string into a lowercase lookup key.
   *
   * @param {string} type - Raw attachment type identifier.
   * @returns {string} Normalized lowercase type key.
   */
  static normalizeType(type) {
    return typeof type === 'string' ? type.trim().toLowerCase() : ''
  }

  /**
   * Registers an `AttachmentModel` constructor for a given attachment `type`.
   *
   * @param {string} type - Attachment type identifier (e.g. `'youtube'`, `'img'`).
   * @param {AttachmentModelConstructor} ModelClass - Constructor extending or compatible with `AttachmentModel`.
   * @returns {AttachmentFactory} This factory instance for method chaining.
   */
  register(type, ModelClass) {
    const key = AttachmentFactory.normalizeType(type)
    if (!key) {
      throw new TypeError('AttachmentFactory.register requires a non-empty type string.')
    }
    if (typeof ModelClass !== 'function') {
      throw new TypeError('AttachmentFactory.register requires a valid model constructor.')
    }
    this.registry.set(key, ModelClass)
    return this
  }

  /**
   * Checks whether a specialized `AttachmentModel` class is registered for `type`.
   *
   * @param {string} type - Attachment type identifier.
   * @returns {boolean} `true` if a specialized constructor is registered.
   */
  has(type) {
    return this.registry.has(AttachmentFactory.normalizeType(type))
  }

  /**
   * Resolves the constructor registered for `type`, or falls back to `AttachmentModel`.
   *
   * @param {string} type - Attachment type identifier.
   * @returns {AttachmentModelConstructor} Matched attachment model constructor.
   */
  resolve(type) {
    const key = AttachmentFactory.normalizeType(type)
    return this.registry.get(key) || AttachmentModel
  }

  /**
   * Instantiates the appropriate `AttachmentModel` subclass from a raw payload or returns an existing model.
   *
   * @param {AttachmentModel | Record<string, unknown>} raw - Raw attachment object or existing `AttachmentModel`.
   * @returns {AttachmentModel} Hydrated `AttachmentModel` (or subclass) instance.
   */
  create(raw) {
    if (raw instanceof AttachmentModel) {
      return raw
    }
    const safeRaw = raw && typeof raw === 'object' ? raw : {}
    const ModelClass = this.resolve(/** @type {string} */ (safeRaw.type))
    if (typeof ModelClass.fromJSON === 'function') {
      return ModelClass.fromJSON(safeRaw)
    }
    return new ModelClass(safeRaw)
  }

  /**
   * Creates a fresh factory pre-populated with all built-in attachment types.
   *
   * @returns {AttachmentFactory} Pre-configured default `AttachmentFactory`.
   */
  static createDefault() {
    const factory = new AttachmentFactory()
    factory
      .register('text', TextAttachment)
      .register('img', ImageAttachment)
      .register('image', ImageAttachment)
      .register('song', SongAttachment)
      .register('spotify', SongAttachment)
      .register('audio', SongAttachment)
      .register('youtube', YoutubeAttachment)
      .register('video', YoutubeAttachment)
    return factory
  }

  /**
   * Returns the shared singleton default `AttachmentFactory` instance.
   *
   * @returns {AttachmentFactory} Shared default `AttachmentFactory`.
   */
  static getDefault() {
    if (!sharedDefaultFactory) {
      sharedDefaultFactory = AttachmentFactory.createDefault()
    }
    return sharedDefaultFactory
  }
}
