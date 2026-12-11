/**
 * @fileoverview Timing constants and helpers for Blackbeard's random eye animations.
 */

export const MIN_BLINK_INTERVAL_MS = 2500
export const MAX_BLINK_INTERVAL_MS = 6500
export const HALF_OPEN_DURATION_MS = 45
export const CLOSED_DURATION_MS = 80
export const LOOK_LEFT_DURATION_MS = 2000
export const LOOK_LEFT_PROBABILITY = 0.15

/**
 * Returns a random delay in milliseconds before the next eye animation.
 *
 * @returns {number} Delay in milliseconds.
 */
export function getRandomBlinkDelayMs() {
  return Math.floor(
    MIN_BLINK_INTERVAL_MS +
    Math.random() * (MAX_BLINK_INTERVAL_MS - MIN_BLINK_INTERVAL_MS + 1)
  )
}

/**
 * Determines whether the next eye animation should be looking left instead of blinking.
 *
 * @returns {boolean} True when Blackbeard should look left.
 */
export function shouldLookLeft() {
  return Math.random() >= 1 - LOOK_LEFT_PROBABILITY
}
