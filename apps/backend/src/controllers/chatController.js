import {
  ChatInputError,
  clearChat,
  getMessages,
  sendMessage
} from '../services/chatService.js'

function isValidConversationId(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 128
}

export function postMessage(req, res, next) {
  const { conversationId, message, targetNode } = req.body ?? {}
  if (!isValidConversationId(conversationId)) {
    return res.status(400).json({ error: 'conversationId must be a non-empty string of at most 128 characters' })
  }
  if (typeof message !== 'string' || !message.trim() || message.length > 5000) {
    return res.status(400).json({ error: 'message must be a non-empty string of at most 5000 characters' })
  }
  if (targetNode !== undefined && (typeof targetNode !== 'string' || !targetNode.trim())) {
    return res.status(400).json({ error: 'targetNode must be a non-empty string when provided' })
  }

  try {
    return res.status(200).json(sendMessage({ conversationId, message: message.trim(), targetNode }))
  } catch (error) {
    if (error instanceof ChatInputError) {
      return res.status(400).json({ error: error.message })
    }
    return next(error)
  }
}

export function fetchMessages(req, res) {
  const { conversationId } = req.query
  if (!isValidConversationId(conversationId)) {
    return res.status(400).json({ error: 'conversationId query parameter is required' })
  }
  return res.status(200).json({ conversationId, messages: getMessages(conversationId) })
}

export function deleteChat(req, res, next) {
  const { conversationId } = req.query
  if (!isValidConversationId(conversationId)) {
    return res.status(400).json({ error: 'conversationId query parameter is required' })
  }

  try {
    return res.status(200).json(clearChat(conversationId))
  } catch (error) {
    return next(error)
  }
}
