import { Router } from "express";
import { deleteChat, fetchMessages, postMessage } from '../controllers/chatController.js'

const router = Router();

router.post('/api/sendmessage', postMessage)
router.get('/api/getmessages', fetchMessages)
router.delete('/api/clearchat', deleteChat)

export default router;
