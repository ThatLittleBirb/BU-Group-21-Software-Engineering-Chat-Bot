/**
 * @fileoverview OOP registry mapping attachment types to `MessageComponent` React subclasses.
 */

import FallbackComponent from './FallbackComponent.jsx'
import ImageComponent from './ImageComponent.jsx'
import MessageComponent from './MessageComponent.jsx'
import SongComponent from './SongComponent.jsx'
import TextComponent from './TextComponent.jsx'
import YoutubeComponent from './YoutubeComponent.jsx'

/**
 * @typedef {typeof MessageComponent} MessageComponentConstructor
 */

/** @type {ComponentRegistry | null} */
let sharedDefaultRegistry = null

/**
 * Registry class resolving attachment type strings to polymorphic `MessageComponent` classes.
 */
export default class ComponentRegistry {
  /**
   * Creates a new `ComponentRegistry` instance.
   *
   * @param {Record<string, MessageComponentConstructor>} [initialComponents] - Optional initial type-to-component map.
   * @param {MessageComponentConstructor} [fallbackComponent] - Fallback component class for unknown types.
   */
  constructor(initialComponents = {}, fallbackComponent = FallbackComponent) {
    /** @type {Map<string, MessageComponentConstructor>} */
    this.components = new Map()

    /** @type {MessageComponentConstructor} */
    this.fallbackComponent =
      typeof fallbackComponent === 'function' ? fallbackComponent : FallbackComponent

    if (initialComponents && typeof initialComponents === 'object') {
      for (const [type, ComponentClass] of Object.entries(initialComponents)) {
        this.register(type, ComponentClass)
      }
    }
  }

  /**
   * Normalizes a type identifier into a lowercase lookup key.
   *
   * @param {string} type - Raw attachment type identifier.
   * @returns {string} Lowercase normalized key.
   */
  static normalizeType(type) {
    return typeof type === 'string' ? type.trim().toLowerCase() : ''
  }

  /**
   * Registers a `MessageComponent` subclass for a given attachment `type`.
   *
   * @param {string} type - Attachment type identifier (e.g. `'youtube'`, `'img'`).
   * @param {MessageComponentConstructor} ComponentClass - React class component extending `MessageComponent`.
   * @returns {ComponentRegistry} This registry instance for chaining.
   */
  register(type, ComponentClass) {
    const key = ComponentRegistry.normalizeType(type)
    if (!key) {
      throw new TypeError('ComponentRegistry.register requires a non-empty type string.')
    }
    if (
      typeof ComponentClass !== 'function' ||
      (ComponentClass !== MessageComponent &&
        !(ComponentClass.prototype instanceof MessageComponent))
    ) {
      throw new TypeError(
        'ComponentRegistry.register requires a class extending MessageComponent.'
      )
    }

    this.components.set(key, ComponentClass)
    return this
  }

  /**
   * Checks whether an explicit `MessageComponent` class is registered for `type`.
   *
   * @param {string} type - Attachment type identifier.
   * @returns {boolean} `true` when registered.
   */
  has(type) {
    return this.components.has(ComponentRegistry.normalizeType(type))
  }

  /**
   * Resolves the `MessageComponent` subclass for `type`, or returns `this.fallbackComponent`.
   *
   * @param {string} type - Attachment type identifier.
   * @returns {MessageComponentConstructor} Resolved `MessageComponent` subclass.
   */
  resolve(type) {
    const key = ComponentRegistry.normalizeType(type)
    return this.components.get(key) || this.fallbackComponent
  }

  /**
   * Creates a fresh `ComponentRegistry` pre-populated with all built-in `MessageComponent` classes.
   *
   * @returns {ComponentRegistry} Pre-configured default `ComponentRegistry`.
   */
  static createDefault() {
    const registry = new ComponentRegistry()
    registry
      .register('text', TextComponent)
      .register('img', ImageComponent)
      .register('image', ImageComponent)
      .register('song', SongComponent)
      .register('spotify', SongComponent)
      .register('audio', SongComponent)
      .register('youtube', YoutubeComponent)
      .register('video', YoutubeComponent)
    return registry
  }

  /**
   * Returns the shared singleton default `ComponentRegistry`.
   *
   * @returns {ComponentRegistry} Shared default `ComponentRegistry`.
   */
  static getDefault() {
    if (!sharedDefaultRegistry) {
      sharedDefaultRegistry = ComponentRegistry.createDefault()
    }
    return sharedDefaultRegistry
  }
}
