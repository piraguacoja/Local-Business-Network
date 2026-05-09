import { Router } from "express";
import { resetAndReseed } from "../lib/store.js";
import { requireAdmin } from "../middlewares/admin.js";

const router = Router();

router.post("/reset", requireAdmin, (_req, res) => {
  resetAndReseed();
  res.status(204).end();
});

export default router;
