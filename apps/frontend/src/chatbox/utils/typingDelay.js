const MIN_TYPING_DELAY_MS = 500
const MAX_TYPING_DELAY_MS = 2500

/**
 * Chooses an integer typing-indicator duration between 500 ms and 2.5 seconds.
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
