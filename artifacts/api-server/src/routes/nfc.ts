import { Router } from "express";
import { getCompanyBySlug, awardPoint } from "../lib/store.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();

router.post("/:slug/tap", requireAuth, (req, res) => {
  const company = getCompanyBySlug(req.params.slug as string);
  if (!company) { res.status(404).json({ error: "Business not found" }); return; }
  const bonusCard = awardPoint(req.userId!, company.id);
  res.json({ bonusCard });
});

export default router;
