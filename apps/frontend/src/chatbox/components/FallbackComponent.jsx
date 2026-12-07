/**
 * @fileoverview Fallback message component extending `MessageComponent` for unknown attachment types.
 */

import MessageComponent from './MessageComponent.jsx'

/**
 * Safe fallback component rendered when an attachment type has no specialized `MessageComponent`.
 *
 * @augments {MessageComponent}
 */
export default class FallbackComponent extends MessageComponent {
  /**
   * Creates a new `FallbackComponent` instance.
   *
   * @param {import('./MessageComponent.jsx').MessageComponentProps} props - Component properties.
   */
  constructor(props) {
    super(props)
  }

  /**
   * Returns `'fallback'` as the canonical component type slug.
   *
   * @returns {string} `'fallback'`
   */
  getComponentType() {
    return 'fallback'
  }

  /**
   * Renders an informative fallback notice naming the unsupported attachment type.
   *
   * @returns {import('react').ReactNode} Fallback notice JSX.
   */
  renderContent() {
    const rawType = this.getAttachment().type
    const label =
      typeof rawType === 'string' && rawType.trim().length > 0
        ? rawType.trim()
        : 'unknown'
    return this.renderFallback(`Unsupported attachment type: "${label}".`)
  }
}
