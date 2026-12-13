/**
 * @fileoverview Chat page connecting the chat UI to the backend API.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import ChatBox from './ChatBox.jsx'
import ChatSession from './chatbox/models/ChatSession.js'
import getRandomTypingDelayMs from './chatbox/utils/typingDelay.js'
import BlackbeardMascot from './BlackbeardMascot.jsx'
import './ChatPage.css'
import {
  clearConversation,
  getConversation,
  mapBackendMessage,
  sendChatMessage,
} from './api/chatApi.js'

const CONVERSATION_STORAGE_KEY = 'chat.conversationId'
const SCROLL_BURN_DURATION_MS = 1450
const SCROLL_UNFURL_DURATION_MS = 450

const EFFECT_DURATIONS_MS = {
  cannon: 900,
  storm: 1400,
  drunk_sway: 3200,
  smoke_beard: 2800,
}

const SMOKE_BEARD_PARTICLES = [
  { symbol: '💨', left: '34%', delay: '0s' },
  { symbol: '🔥', left: '46%', delay: '0.18s' },
  { symbol: '💨', left: '58%', delay: '0.35s' },
  { symbol: '🔥', left: '40%', delay: '0.6s' },
  { symbol: '💨', left: '52%', delay: '0.85s' },
  { symbol: '🔥', left: '48%', delay: '1.1s' },
]

const SCROLL_FLAMES = [
  { left: '5%', width: '13%', height: '86px', delay: '0s', duration: '0.34s' },
  { left: '14%', width: '15%', height: '112px', delay: '0.09s', duration: '0.41s' },
  { left: '24%', width: '14%', height: '98px', delay: '0.04s', duration: '0.36s' },
  { left: '34%', width: '16%', height: '126px', delay: '0.14s', duration: '0.43s' },
  { left: '44%', width: '15%', height: '108px', delay: '0.06s', duration: '0.38s' },
  { left: '54%', width: '16%', height: '122px', delay: '0.12s', duration: '0.4s' },
  { left: '64%', width: '14%', height: '102px', delay: '0.03s', duration: '0.35s' },
  { left: '74%', width: '15%', height: '116px', delay: '0.11s', duration: '0.42s' },
  { left: '84%', width: '14%', height: '96px', delay: '0.07s', duration: '0.37s' },
  { left: '93%', width: '12%', height: '82px', delay: '0.15s', duration: '0.33s' },
]

const SCROLL_SMOKE_PUFFS = [
  { left: '12%', size: '96px', delay: '0.05s' },
  { left: '28%', size: '124px', delay: '0.18s' },
  { left: '44%', size: '110px', delay: '0.1s' },
  { left: '58%', size: '132px', delay: '0.24s' },
  { left: '74%', size: '112px', delay: '0.14s' },
  { left: '88%', size: '94px', delay: '0.28s' },
]

const SCROLL_EMBERS = [
  { left: '10%', top: '12%', size: '7px', delay: '0.08s', driftX: '-26px', kind: 'ember' },
  { left: '19%', top: '24%', size: '6px', delay: '0.2s', driftX: '22px', kind: 'ash' },
  { left: '27%', top: '16%', size: '8px', delay: '0.12s', driftX: '-18px', kind: 'ember' },
  { left: '35%', top: '34%', size: '9px', delay: '0.35s', driftX: '32px', kind: 'ember' },
  { left: '43%', top: '22%', size: '7px', delay: '0.22s', driftX: '-28px', kind: 'ash' },
  { left: '51%', top: '42%', size: '8px', delay: '0.46s', driftX: '24px', kind: 'ember' },
  { left: '59%', top: '28%', size: '6px', delay: '0.3s', driftX: '-22px', kind: 'ember' },
  { left: '67%', top: '50%', size: '9px', delay: '0.56s', driftX: '34px', kind: 'ash' },
  { left: '75%', top: '36%', size: '7px', delay: '0.4s', driftX: '-30px', kind: 'ember' },
  { left: '83%', top: '48%', size: '8px', delay: '0.52s', driftX: '20px', kind: 'ember' },
  { left: '90%', top: '30%', size: '6px', delay: '0.32s', driftX: '-24px', kind: 'ash' },
  { left: '22%', top: '60%', size: '7px', delay: '0.68s', driftX: '28px', kind: 'ember' },
  { left: '38%', top: '68%', size: '8px', delay: '0.78s', driftX: '-32px', kind: 'ash' },
  { left: '55%', top: '72%', size: '7px', delay: '0.84s', driftX: '26px', kind: 'ember' },
  { left: '72%', top: '76%', size: '8px', delay: '0.9s', driftX: '-20px', kind: 'ember' },
  { left: '85%', top: '82%', size: '7px', delay: '0.96s', driftX: '18px', kind: 'ash' },
]

/**
 * Checks whether the user prefers reduced motion.
 *
 * @returns {boolean} True when reduced motion is requested.
 */
function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * Returns a stable conversation ID for the current browser tab.
 *
 * @returns {string} Stored or newly generated conversation ID.
 */
function getConversationId() {
  let conversationId = sessionStorage.getItem(CONVERSATION_STORAGE_KEY)
  if (!conversationId) {
    conversationId =
      typeof globalThis.crypto?.randomUUID === 'function'
        ? globalThis.crypto.randomUUID()
        : `chat-${Date.now()}-${Math.random().toString(36).slice(2)}`
    sessionStorage.setItem(CONVERSATION_STORAGE_KEY, conversationId)
  }
  return conversationId
}

/**
 * Displays the transcript and coordinates its API-backed conversation state.
 *
 * @param {{ onSettingsClick?: () => void }} [props] - Optional app settings navigation callback.
 * @returns {import('react').ReactNode} Chat page.
 */
export default function ChatPage({ onSettingsClick } = {}) {
  const [session] = useState(() => new ChatSession({ isTyping: true }))
  const [conversationId, setConversationId] = useState('')
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [activeEffect, setActiveEffect] = useState(null)
  const [resetPhase, setResetPhase] = useState('idle')
  const [burnRunId, setBurnRunId] = useState(0)
  const busyRef = useRef(true)
  const mountedRef = useRef(false)
  const startedInitialLoadRef = useRef(false)
  const initialQuickRepliesRef = useRef([])
  const isHydratingHistoryRef = useRef(false)
  const effectTimeoutRef = useRef(null)
  const effectRunIdRef = useRef(0)
  const unfurlTimeoutRef = useRef(null)

  const clearActiveEffect = useCallback(() => {
    if (effectTimeoutRef.current !== null) {
      clearTimeout(effectTimeoutRef.current)
      effectTimeoutRef.current = null
    }
    setActiveEffect(null)
  }, [])

  const handleEffectTrigger = useCallback((effects) => {
    if (isHydratingHistoryRef.current || !Array.isArray(effects)) {
      return
    }

    const supportedEffect = effects.find(
      (effect) => typeof effect === 'string' && Object.hasOwn(EFFECT_DURATIONS_MS, effect)
    )
    if (!supportedEffect) {
      return
    }

    if (effectTimeoutRef.current !== null) {
      clearTimeout(effectTimeoutRef.current)
      effectTimeoutRef.current = null
    }

    effectRunIdRef.current += 1
    const runId = effectRunIdRef.current
    setActiveEffect({ name: supportedEffect, runId })

    effectTimeoutRef.current = setTimeout(() => {
      effectTimeoutRef.current = null
      if (mountedRef.current) {
        setActiveEffect((current) => (current?.runId === runId ? null : current))
      }
    }, EFFECT_DURATIONS_MS[supportedEffect])
  }, [])

  /**
   * Updates both the rendered busy state and its synchronous event-handler guard.
   *
   * @param {boolean} value - Whether a request is in progress.
   * @returns {void}
   */
  function updateBusy(value) {
    busyRef.current = value
    setBusy(value)
  }

  /**
   * Loads the current conversation and hydrates the chat session.
   *
   * @returns {Promise<void>} Resolves when the initial history request completes.
   */
  const loadConversation = useCallback(async () => {
    updateBusy(true)
    setError('')
    session.setTyping(true)
    try {
      const id = getConversationId()
      const history = await getConversation(id)
      if (!mountedRef.current) {
        return
      }

      session.reset()
      session.setTyping(true)
      initialQuickRepliesRef.current = history.quickReplies
      session.setQuickReplies(history.quickReplies)
      isHydratingHistoryRef.current = true
      try {
        history.messages.map(mapBackendMessage).forEach((message) => session.addMessage(message))
      } finally {
        isHydratingHistoryRef.current = false
      }
      setConversationId(id)
    } catch (requestError) {
      if (mountedRef.current) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : 'Unable to load the conversation.'
        )
      }
    } finally {
      if (mountedRef.current) {
        session.setTyping(false)
        updateBusy(false)
      }
    }
  }, [session])

  useEffect(() => {
    mountedRef.current = true
    if (!startedInitialLoadRef.current) {
      startedInitialLoadRef.current = true
      void Promise.resolve().then(() => {
        if (mountedRef.current) {
          return loadConversation()
        }
      })
    }
    return () => {
      mountedRef.current = false
      if (effectTimeoutRef.current !== null) {
        clearTimeout(effectTimeoutRef.current)
        effectTimeoutRef.current = null
      }
      if (unfurlTimeoutRef.current !== null) {
        clearTimeout(unfurlTimeoutRef.current)
        unfurlTimeoutRef.current = null
      }
    }

  }, [loadConversation])

  /**
   * Sends a text message or selected quick reply to the backend.
   *
   * @param {string} message - User message or quick-reply label.
   * @param {string} [targetNode] - Quick-reply target node, when applicable.
   * @returns {Promise<void>} Resolves when the turn request completes.
   */
  const sendTurn = useCallback(
    async (message, targetNode) => {
      if (busyRef.current || !conversationId) {
        return
      }

      updateBusy(true)
      setError('')
      const typingDelayMs = getRandomTypingDelayMs()
      const typingStartedAt = Date.now()
      session.setTyping(true)
      try {
        const response = await sendChatMessage({ conversationId, message, targetNode })
        if (!mountedRef.current) {
          return
        }
        const remainingDelay = typingDelayMs - (Date.now() - typingStartedAt)
        if (remainingDelay > 0) {
          await new Promise((resolve) => setTimeout(resolve, remainingDelay))
        }
        if (!mountedRef.current) {
          return
        }
        response.messages
          .filter(({ author }) => author === 'bot')
          .map(mapBackendMessage)
          .forEach((botMessage) => session.addMessage(botMessage))
        session.setQuickReplies(response.quickReplies)
      } catch (requestError) {
        if (mountedRef.current) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to send the message.'
          )
        }
      } finally {
        if (mountedRef.current) {
          session.setTyping(false)
          updateBusy(false)
        }
      }
    },
    [conversationId, session]
  )

  /**
   * Burns down the scroll, clears the backend conversation, and resets the local transcript.
   *
   * @returns {Promise<void>} Resolves when the burn animation and clear request complete.
   */
  const handleReset = useCallback(async () => {
    if (busyRef.current || !conversationId) {
      return
    }

    updateBusy(true)
    setError('')
    clearActiveEffect()
    if (unfurlTimeoutRef.current !== null) {
      clearTimeout(unfurlTimeoutRef.current)
      unfurlTimeoutRef.current = null
    }

    const shouldAnimate = !prefersReducedMotion()
    if (shouldAnimate) {
      setBurnRunId((current) => current + 1)
      setResetPhase('burning')
    } else {
      session.setTyping(true)
    }

    const burnPromise = shouldAnimate
      ? new Promise((resolve) => setTimeout(resolve, SCROLL_BURN_DURATION_MS))
      : Promise.resolve()

    try {
      await clearConversation(conversationId)
      if (!mountedRef.current) {
        return
      }
      const history = await getConversation(conversationId)
      if (!mountedRef.current) {
        return
      }
      await burnPromise
      if (!mountedRef.current) {
        return
      }
      session.reset()
      initialQuickRepliesRef.current = history.quickReplies
      session.setQuickReplies(history.quickReplies)
      isHydratingHistoryRef.current = true
      try {
        history.messages.map(mapBackendMessage).forEach((message) => session.addMessage(message))
      } finally {
        isHydratingHistoryRef.current = false
      }
      if (shouldAnimate) {
        setResetPhase('unfurling')
        unfurlTimeoutRef.current = setTimeout(() => {
          unfurlTimeoutRef.current = null
          if (mountedRef.current) {
            setResetPhase('idle')
          }
        }, SCROLL_UNFURL_DURATION_MS)
      } else {
        setResetPhase('idle')
      }
    } catch (requestError) {
      if (mountedRef.current) {
        setResetPhase('idle')
        setError(
          requestError instanceof Error
            ? requestError.message
            : 'Unable to clear the conversation.'
        )
      }
    } finally {
      if (mountedRef.current) {
        session.setTyping(false)
        updateBusy(false)
      }
    }
  }, [conversationId, session, clearActiveEffect])

  const activeEffectName = activeEffect?.name ?? ''

  return (
    <div
      className="chat-page"
      data-effect={activeEffectName || undefined}
      data-reset-phase={resetPhase !== 'idle' ? resetPhase : undefined}
    >
      {activeEffectName === 'cannon' || activeEffectName === 'storm' ? (
        <div
          key={activeEffect.runId}
          className={`chat-page__effect-overlay chat-page__effect-overlay--${activeEffectName}`}
          aria-hidden="true"
        />
      ) : null}
      <h1 className="chat-page__title">Chat</h1>
      {error ? (
        <div role="alert" className="chat-page__error">
          <p>{error}</p>
          {!conversationId ? (
            <button type="button" onClick={loadConversation} disabled={busy}>
              Retry loading
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="chat-layout">
        <div
          className={
            activeEffectName
              ? `chat-layout__mascot chat-layout__mascot--effect-${activeEffectName}`
              : 'chat-layout__mascot'
          }
          aria-hidden="true"
        >
          <BlackbeardMascot activeEffect={activeEffectName} />
          {activeEffectName === 'smoke_beard' ? (
            <div key={activeEffect.runId} className="chat-layout__beard-smoke">
              {SMOKE_BEARD_PARTICLES.map((particle, index) => (
                <span
                  key={index}
                  className="chat-layout__beard-smoke-particle"
                  style={{ left: particle.left, animationDelay: particle.delay }}
                >
                  {particle.symbol}
                </span>
              ))}
            </div>
          ) : null}
        </div>
        <div className="chat-layout__main">
          <div className="chat-layout__scroll-stage">
            <div
              className={
                resetPhase === 'burning'
                  ? 'chat-layout__scroll-wrapper chat-layout__scroll-wrapper--burning'
                  : resetPhase === 'unfurling'
                    ? 'chat-layout__scroll-wrapper chat-layout__scroll-wrapper--unfurling'
                    : 'chat-layout__scroll-wrapper'
              }
            >
              <ChatBox
                session={session}
                botName="Blackbeard"
                showReset={false}
                onSettingsClick={onSettingsClick}
                onEffectTrigger={handleEffectTrigger}
                onSendMessage={(message) => void sendTurn(message.text)}
                onSelectQuickReply={(reply) => void sendTurn(reply.label, reply.target)}
              />
            </div>
            {resetPhase === 'burning' ? (
              <div key={burnRunId} className="chat-scroll-fire" aria-hidden="true">
                <div className="chat-scroll-fire__ambient-glow" />
                <div className="chat-scroll-fire__front">
                  <div className="chat-scroll-fire__scorch" />
                  <div className="chat-scroll-fire__ember-line" />
                  <div className="chat-scroll-fire__flames">
                    {SCROLL_FLAMES.map((flame, index) => (
                      <span
                        key={index}
                        className="chat-scroll-fire__flame"
                        style={{
                          left: flame.left,
                          width: flame.width,
                          height: flame.height,
                          animationDelay: flame.delay,
                          animationDuration: flame.duration,
                        }}
                      />
                    ))}
                  </div>
                  <div className="chat-scroll-fire__smoke-layer">
                    {SCROLL_SMOKE_PUFFS.map((puff, index) => (
                      <span
                        key={index}
                        className="chat-scroll-fire__smoke"
                        style={{
                          left: puff.left,
                          width: puff.size,
                          height: puff.size,
                          animationDelay: puff.delay,
                        }}
                      />
                    ))}
                  </div>
                </div>
                <div className="chat-scroll-fire__particles">
                  {SCROLL_EMBERS.map((particle, index) => (
                    <span
                      key={index}
                      className={`chat-scroll-fire__particle chat-scroll-fire__particle--${particle.kind}`}
                      style={{
                        left: particle.left,
                        top: particle.top,
                        width: particle.size,
                        height: particle.size,
                        animationDelay: particle.delay,
                        '--drift-x': particle.driftX,
                      }}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className={
              resetPhase === 'burning'
                ? 'chat-page__reset-btn chat-page__reset-btn--burning'
                : 'chat-page__reset-btn'
            }
            onClick={() => void handleReset()}
            disabled={busy || !conversationId}
          >
            Reset conversation
          </button>
        </div>
      </div>
    </div>
  )
}