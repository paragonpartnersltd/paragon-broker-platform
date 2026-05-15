import { Router, type IRouter } from "express";
import { getTenantContext } from "../middleware/tenantContext";
import { timeService } from "../services/timeService";
import { userProfileRepository } from "../repositories/userProfileRepository";

const router: IRouter = Router();

router.post("/time/heartbeat", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { page, secondsActive } = req.body ?? {};
  if (typeof page !== "string" || typeof secondsActive !== "number" || secondsActive < 1) {
    res.status(400).json({ error: "Invalid body" }); return;
  }
  await timeService.heartbeat(ctx.userId, ctx.orgId, page, Math.min(secondsActive, 120));
  res.status(200).json({ ok: true });
});

router.get("/time/summary", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const profile = await userProfileRepository.findByUserId(ctx.userId);
  const role = profile?.role ?? "broker";
  const summary = await timeService.getSummary(ctx.userId, ctx.orgId, role);
  res.json(summary);
});

router.get("/time/report", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const profile = await userProfileRepository.findByUserId(ctx.userId);
  if (profile?.role !== "admin" && profile?.role !== "rep") {
    res.status(403).json({ error: "Forbidden" }); return;
  }
  const report = await timeService.getAdminReport(ctx.orgId);
  res.json(report);
});

router.get("/time/entries", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const entries = await timeService.listEntries(ctx.orgId);
  res.json(entries);
});

router.post("/time/entries", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { date, durationMinutes, category, groupId, groupName, description } = req.body ?? {};
  if (typeof date !== "string" || typeof durationMinutes !== "number" || typeof category !== "string") {
    res.status(400).json({ error: "Invalid body" }); return;
  }
  const entry = await timeService.createEntry({
    loggedByUserId: ctx.userId,
    orgId: ctx.orgId,
    date,
    durationMinutes,
    category,
    groupId: typeof groupId === "number" ? groupId : undefined,
    groupName: typeof groupName === "string" ? groupName : undefined,
    description: typeof description === "string" ? description : undefined,
  });
  res.status(201).json(entry);
});

router.delete("/time/entries/:id", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  await timeService.deleteEntry(id, ctx.userId);
  res.status(204).send();
});

export default router;
