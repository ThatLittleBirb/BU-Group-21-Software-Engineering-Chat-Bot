/**
 * @fileoverview Chat page connecting the chat UI to the backend API.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import ChatBox from './ChatBox.jsx'
import ChatSession from './chatbox/models/ChatSession.js'
import getRandomTypingDelayMs from './chatbox/utils/typingDelay.js'
import blackbeardImg from './assets/blackbeard.png'
import './ChatPage.css'
import {
  clearConversation,
  getConversation,
  mapBackendMessage,
  sendChatMessage,
} from './api/chatApi.js'

const CONVERSATION_STORAGE_KEY = 'chat.conversationId'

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
  const busyRef = useRef(true)
  const mountedRef = useRef(false)
  const startedInitialLoadRef = useRef(false)
  const initialQuickRepliesRef = useRef([])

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
      history.messages.map(mapBackendMessage).forEach((message) => session.addMessage(message))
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
   * Clears the backend conversation before resetting the local transcript.
   *
   * @returns {Promise<void>} Resolves when the clear request completes.
   */
  const handleReset = useCallback(async () => {
    if (busyRef.current || !conversationId) {
      return
    }

    updateBusy(true)
    setError('')
    session.setTyping(true)
    try {
      await clearConversation(conversationId)
      if (!mountedRef.current) {
        return
      }
      const history = await getConversation(conversationId)
      if (!mountedRef.current) {
        return
      }
      session.reset()
      initialQuickRepliesRef.current = history.quickReplies
      session.setQuickReplies(history.quickReplies)
      history.messages.map(mapBackendMessage).forEach((message) => session.addMessage(message))
    } catch (requestError) {
      if (mountedRef.current) {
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
  }, [conversationId, session])

  return (
    <div className="chat-page">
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
        <div className="chat-layout__mascot" aria-hidden="true">
          <img
            src={blackbeardImg}
            alt=""
            className="chat-layout__mascot-img"
          />
        </div>
        <div className="chat-layout__main">
          <ChatBox
            session={session}
            botName="Blackbeard"
            showReset={false}
            onSettingsClick={onSettingsClick}
            onSendMessage={(message) => void sendTurn(message.text)}
            onSelectQuickReply={(reply) => void sendTurn(reply.label, reply.target)}
          />
          <button
            type="button"
            className="chat-page__reset-btn"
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