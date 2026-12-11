/**
 * @fileoverview Timing constants and helper for Blackbeard's random eye blink animation.
 */

export const MIN_BLINK_INTERVAL_MS = 2500
export const MAX_BLINK_INTERVAL_MS = 6500
export const HALF_OPEN_DURATION_MS = 45
export const CLOSED_DURATION_MS = 80

/**
 * Returns a random delay in milliseconds before the next blink.
 *
 * @returns {number} Delay in milliseconds.
 */
export function getRandomBlinkDelayMs() {
  return Math.floor(
    MIN_BLINK_INTERVAL_MS +
      Math.random() * (MAX_BLINK_INTERVAL_MS - MIN_BLINK_INTERVAL_MS + 1)
  )
}
