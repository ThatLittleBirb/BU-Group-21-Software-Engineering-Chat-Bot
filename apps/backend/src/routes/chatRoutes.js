import { Router } from "express";

const router = Router();

router.get("/api/messages", (req, res) => {
    res.send("Testy testy");
})

export default router;