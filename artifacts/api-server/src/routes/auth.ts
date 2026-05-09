import { Router } from "express";
import { createUser, createSession, deleteSession } from "../lib/store.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();

router.post("/login", (req, res) => {
  const { name, email } = req.body as { name?: string; email?: string };
  if (!name?.trim() || !email?.trim()) {
    res.status(400).json({ error: "name and email are required" });
    return;
  }
  const user = createUser(name.trim(), email.trim().toLowerCase());
  const token = createSession(user.id);
  res.json({ user, token });
});

router.post("/logout", requireAuth, (req, res) => {
  const auth = req.headers.authorization!;
  const token = auth.slice(7);
  deleteSession(token);
  res.status(204).end();
});

export default router;
