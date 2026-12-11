/**
 * @fileoverview Animated Blackbeard mascot component with fast random eye blinking.
 */

import { useEffect, useState } from 'react'
import eyesClosedImg from './assets/blackbeard/eyes_closed.png'
import eyesHalfOpenImg from './assets/blackbeard/eyes_half_open.png'
import eyesOpenImg from './assets/blackbeard/eyes_open.png'
import {
  CLOSED_DURATION_MS,
  HALF_OPEN_DURATION_MS,
  getRandomBlinkDelayMs,
} from './chatbox/utils/blackbeardBlink.js'

const BLACKBEARD_FRAMES = {
  open: eyesOpenImg,
  half: eyesHalfOpenImg,
  closed: eyesClosedImg,
}

/**
 * Renders the Blackbeard mascot with a fast random blinking animation.
 *
 * @param {{ className?: string }} [props] - Optional image CSS class name.
 * @returns {import('react').ReactNode} Animated mascot image element.
 */
export default function BlackbeardMascot({
  className = 'chat-layout__mascot-img',
} = {}) {
  const [eyeState, setEyeState] = useState('open')

  useEffect(() => {
    if (typeof Image !== 'undefined') {
      for (const src of [eyesHalfOpenImg, eyesClosedImg]) {
        const img = new Image()
        img.src = src
      }
    }

    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return undefined
    }

    let cancelled = false
    const timeouts = new Set()

    const scheduleTimeout = (callback, delayMs) => {
      const id = setTimeout(() => {
        timeouts.delete(id)
        if (!cancelled) {
          callback()
        }
      }, delayMs)
      timeouts.add(id)
    }

    const scheduleNextBlink = () => {
      scheduleTimeout(() => {
        setEyeState('half')
        scheduleTimeout(() => {
          setEyeState('closed')
          scheduleTimeout(() => {
            setEyeState('half')
            scheduleTimeout(() => {
              setEyeState('open')
              scheduleNextBlink()
            }, HALF_OPEN_DURATION_MS)
          }, CLOSED_DURATION_MS)
        }, HALF_OPEN_DURATION_MS)
      }, getRandomBlinkDelayMs())
    }

    scheduleNextBlink()

    return () => {
      cancelled = true
      for (const id of timeouts) {
        clearTimeout(id)
      }
      timeouts.clear()
    }
  }, [])

  return (
    <img src={BLACKBEARD_FRAMES[eyeState]} alt="" className={className} />
  )
}
