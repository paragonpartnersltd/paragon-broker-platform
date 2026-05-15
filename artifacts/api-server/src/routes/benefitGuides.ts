import { Router } from "express";
import { benefitGuideService } from "../services/benefitGuideService";
import { auditLogService } from "../services/auditLogService";
import { getTenantContext } from "../middleware/tenantContext";

const router = Router();

router.get("/benefit-guides", async (req, res): Promise<void> => {
  try {
    const ctx = getTenantContext(req);
    if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
    const guides = await benefitGuideService.listGuides(ctx.tenantId);
    res.json(guides);
  } catch {
    res.status(500).json({ error: "Failed to fetch benefit guides" });
  }
});

router.get("/benefit-guides/:id", async (req, res): Promise<void> => {
  try {
    const ctx = getTenantContext(req);
    if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
    const guide = await benefitGuideService.getGuide(parseInt(req.params.id), ctx.tenantId);
    if (!guide) { res.status(404).json({ error: "Not found" }); return; }
    res.json(guide);
  } catch {
    res.status(500).json({ error: "Failed to fetch benefit guide" });
  }
});

router.post("/benefit-guides", async (req, res): Promise<void> => {
  try {
    const ctx = getTenantContext(req);
    if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
    const guide = await benefitGuideService.createGuide(ctx.tenantId, ctx.orgId, req.body);
    auditLogService.log({ tenantId: ctx.tenantId, orgId: ctx.orgId, userId: ctx.userId, action: "benefitGuide.create", resourceType: "benefitGuide", resourceId: guide.id, ipAddress: auditLogService.getIp(req) });
    res.status(201).json(guide);
  } catch {
    res.status(500).json({ error: "Failed to create benefit guide" });
  }
});

router.put("/benefit-guides/:id", async (req, res): Promise<void> => {
  try {
    const ctx = getTenantContext(req);
    if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
    const guide = await benefitGuideService.updateGuide(parseInt(req.params.id), ctx.tenantId, req.body);
    if (!guide) { res.status(404).json({ error: "Not found" }); return; }
    res.json(guide);
  } catch {
    res.status(500).json({ error: "Failed to update benefit guide" });
  }
});

router.delete("/benefit-guides/:id", async (req, res): Promise<void> => {
  try {
    const ctx = getTenantContext(req);
    if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
    await benefitGuideService.deleteGuide(parseInt(req.params.id), ctx.tenantId);
    auditLogService.log({ tenantId: ctx.tenantId, orgId: ctx.orgId, userId: ctx.userId, action: "benefitGuide.delete", resourceType: "benefitGuide", resourceId: req.params.id, ipAddress: auditLogService.getIp(req) });
    res.status(204).send();
  } catch {
    res.status(500).json({ error: "Failed to delete benefit guide" });
  }
});

export default router;
