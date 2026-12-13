/**
 * @fileoverview Animated Blackbeard mascot component with fast random eye blinking and looking left.
 */

import { useEffect, useState } from 'react'
import eyesLeftImg from './assets/blackbeard/blackbeard_eyes_left.png'
import eyesClosedImg from './assets/blackbeard/eyes_closed.png'
import eyesHalfOpenImg from './assets/blackbeard/eyes_half_open.png'
import eyesOpenImg from './assets/blackbeard/eyes_open.png'
import {
  CLOSED_DURATION_MS,
  HALF_OPEN_DURATION_MS,
  LOOK_LEFT_DURATION_MS,
  getRandomBlinkDelayMs,
  shouldLookLeft,
} from './chatbox/utils/blackbeardBlink.js'

const BLACKBEARD_FRAMES = {
  open: eyesOpenImg,
  half: eyesHalfOpenImg,
  closed: eyesClosedImg,
  left: eyesLeftImg,
}

/**
 * Renders the Blackbeard mascot with a fast random blinking animation.
 *
 * @param {{ className?: string, activeEffect?: string }} [props] - Optional image CSS class name and active effect name.
 * @returns {import('react').ReactNode} Animated mascot image element.
 */
export default function BlackbeardMascot({
  className = 'chat-layout__mascot-img',
  activeEffect = '',
} = {}) {
  const [eyeState, setEyeState] = useState('open')

  useEffect(() => {
    if (typeof Image !== 'undefined') {
      for (const src of [eyesHalfOpenImg, eyesClosedImg, eyesLeftImg]) {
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

    const scheduleNextAction = () => {
      scheduleTimeout(() => {
        if (shouldLookLeft()) {
          setEyeState('left')
          scheduleTimeout(() => {
            setEyeState('open')
            scheduleNextAction()
          }, LOOK_LEFT_DURATION_MS)
          return
        }

        setEyeState('half')
        scheduleTimeout(() => {
          setEyeState('closed')
          scheduleTimeout(() => {
            setEyeState('half')
            scheduleTimeout(() => {
              setEyeState('open')
              scheduleNextAction()
            }, HALF_OPEN_DURATION_MS)
          }, CLOSED_DURATION_MS)
        }, HALF_OPEN_DURATION_MS)
      }, getRandomBlinkDelayMs())
    }

    scheduleNextAction()

    return () => {
      cancelled = true
      for (const id of timeouts) {
        clearTimeout(id)
      }
      timeouts.clear()
    }
  }, [])

  const resolvedClassName = activeEffect
    ? `${className} chat-layout__mascot-img--effect-${activeEffect}`
    : className

  return (
    <img
      src={BLACKBEARD_FRAMES[eyeState]}
      alt=""
      className={resolvedClassName}
      data-effect={activeEffect || undefined}
    />
  )
}
