const MIN_TYPING_DELAY_MS = 500
const MAX_TYPING_DELAY_MS = 2500

/**
 * Chooses an integer typing-indicator duration between one and four seconds.
 *
 * @returns {number} Random delay in milliseconds.
 */
export default function getRandomTypingDelayMs() {
  return (
    Math.floor(
      Math.random() * (MAX_TYPING_DELAY_MS - MIN_TYPING_DELAY_MS + 1)
    ) + MIN_TYPING_DELAY_MS
  )
}
