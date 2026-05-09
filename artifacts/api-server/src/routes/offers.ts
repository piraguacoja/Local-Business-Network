import { Router } from "express";
import {
  getActiveOffers,
  getAllOffers,
  getOffer,
  createOffer,
  updateOffer,
  deleteOffer,
} from "../lib/store.js";
import { requireAdmin } from "../middlewares/admin.js";

const router = Router();

router.get("/", (req, res) => {
  const companyId = typeof req.query.companyId === "string" ? req.query.companyId : undefined;
  res.json(getActiveOffers(companyId));
});

// Must be registered before /:id
router.get("/all", requireAdmin, (_req, res) => {
  res.json(getAllOffers());
});

router.post("/", requireAdmin, (req, res) => {
  const data = req.body;
  if (!data.companyId || !data.title || !data.expiresAt) {
    res.status(400).json({ error: "companyId, title and expiresAt are required" });
    return;
  }
  const offer = createOffer({
    companyId: data.companyId,
    title: data.title,
    description: data.description ?? "",
    expiresAt: data.expiresAt,
    isActive: data.isActive ?? true,
  });
  res.status(201).json(offer);
});

router.patch("/:id", requireAdmin, (req, res) => {
  const updated = updateOffer(req.params.id as string, req.body);
  if (!updated) { res.status(404).json({ error: "Not found" }); return; }
  res.json(updated);
});

router.delete("/:id", requireAdmin, (req, res) => {
  const deleted = deleteOffer(req.params.id as string);
  if (!deleted) { res.status(404).json({ error: "Not found" }); return; }
  res.status(204).end();
});

export default router;
