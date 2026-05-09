import { Router } from "express";
import { getUser, followCompany, unfollowCompany, getUserBonusCards } from "../lib/store.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();

router.get("/me", requireAuth, (req, res) => {
  const user = getUser(req.userId!);
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  res.json(user);
});

router.post("/me/follows/:companyId", requireAuth, (req, res) => {
  const user = followCompany(req.userId!, req.params.companyId as string);
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  res.json(user);
});

router.delete("/me/follows/:companyId", requireAuth, (req, res) => {
  const user = unfollowCompany(req.userId!, req.params.companyId as string);
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  res.json(user);
});

router.get("/me/bonus-cards", requireAuth, (req, res) => {
  res.json(getUserBonusCards(req.userId!));
});

export default router;
