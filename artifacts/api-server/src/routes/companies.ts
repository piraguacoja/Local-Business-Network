import { Router } from "express";
import {
  getCompanies,
  getCompany,
  getCompanyBySlug,
  createCompany,
  updateCompany,
} from "../lib/store.js";
import { requireAdmin } from "../middlewares/admin.js";

const router = Router();

router.get("/", (_req, res) => {
  res.json(getCompanies());
});

// Must be registered before /:id
router.get("/by-slug/:slug", (req, res) => {
  const company = getCompanyBySlug(req.params.slug as string);
  if (!company) { res.status(404).json({ error: "Not found" }); return; }
  res.json(company);
});

router.get("/:id", (req, res) => {
  const company = getCompany(req.params.id as string);
  if (!company) { res.status(404).json({ error: "Not found" }); return; }
  res.json(company);
});

router.post("/", requireAdmin, (req, res) => {
  const data = req.body;
  if (!data.name || !data.nfcSlug) {
    res.status(400).json({ error: "name and nfcSlug are required" });
    return;
  }
  const company = createCompany({
    name: data.name,
    category: data.category ?? "",
    description: data.description ?? "",
    logo: data.logo ?? "",
    socialLinks: data.socialLinks ?? {},
    nfcSlug: data.nfcSlug,
    subscriptionActive: data.subscriptionActive ?? true,
  });
  res.status(201).json(company);
});

router.patch("/:id", requireAdmin, (req, res) => {
  const updated = updateCompany(req.params.id as string, req.body);
  if (!updated) { res.status(404).json({ error: "Not found" }); return; }
  res.json(updated);
});

export default router;
