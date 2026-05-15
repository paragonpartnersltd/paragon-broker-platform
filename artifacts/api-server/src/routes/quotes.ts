import { Router } from "express";
import multer from "multer";
import { quoteService } from "../services/quoteService";
import { auditLogService } from "../services/auditLogService";
import { getTenantContext } from "../middleware/tenantContext";
import { logger } from "../lib/logger";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

// ── LIST quote analyses ──────────────────────────────────────────────────────
router.get("/quotes", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const analyses = await quoteService.listAnalyses(ctx.tenantId);
  res.json(analyses);
});

// ── CREATE quote analysis ────────────────────────────────────────────────────
router.post("/quotes", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const { groupId, groupName, title } = req.body ?? {};
  if (typeof groupId !== "number" || !groupName?.trim() || !title?.trim()) {
    return res.status(400).json({ error: "groupId (number), groupName, and title are required" });
  }
  const row = await quoteService.createAnalysis(ctx.tenantId, ctx.orgId, req.body);
  auditLogService.log({ tenantId: ctx.tenantId, orgId: ctx.orgId, userId: ctx.userId, action: "quote.create", resourceType: "quote", resourceId: row.id, ipAddress: auditLogService.getIp(req) });
  res.status(201).json(row);
});

// ── GET quote analysis with plans ───────────────────────────────────────────
router.get("/quotes/:id", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const id = parseInt(req.params.id);
  const result = await quoteService.getAnalysis(id, ctx.tenantId);
  if (!result) return res.status(404).json({ error: "Not found" });
  res.json(result);
});

// ── UPDATE quote analysis ────────────────────────────────────────────────────
router.put("/quotes/:id", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const id = parseInt(req.params.id);
  const row = await quoteService.updateAnalysis(id, ctx.tenantId, req.body);
  res.json(row);
});

// ── DELETE quote analysis ────────────────────────────────────────────────────
router.delete("/quotes/:id", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const id = parseInt(req.params.id);
  await quoteService.deleteAnalysis(id, ctx.tenantId);
  auditLogService.log({ tenantId: ctx.tenantId, orgId: ctx.orgId, userId: ctx.userId, action: "quote.delete", resourceType: "quote", resourceId: id, ipAddress: auditLogService.getIp(req) });
  res.status(204).send();
});

// ── CREATE plan ──────────────────────────────────────────────────────────────
router.post("/quotes/:id/plans", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const quoteAnalysisId = parseInt(req.params.id);
  const row = await quoteService.createPlan(quoteAnalysisId, ctx.tenantId, ctx.orgId, req.body);
  res.status(201).json(row);
});

// ── UPDATE plan ──────────────────────────────────────────────────────────────
router.put("/quotes/:id/plans/:planId", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const planId = parseInt(req.params.planId);
  const row = await quoteService.updatePlan(planId, ctx.tenantId, req.body);
  res.json(row);
});

// ── DELETE plan ──────────────────────────────────────────────────────────────
router.delete("/quotes/:id/plans/:planId", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const planId = parseInt(req.params.planId);
  await quoteService.deletePlan(planId, ctx.tenantId);
  res.status(204).send();
});

// ── AI RECOMMENDATION ───────────────────────────────────────────────────────
router.post("/quotes/:id/ai-recommendation", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const id = parseInt(req.params.id);
  try {
    const result = await quoteService.generateRecommendation(id, ctx.tenantId);
    if (!result) return res.status(422).json({ error: "No saved plans found to analyze. Upload and save at least one plan first." });
    res.json(result);
  } catch (err: any) {
    logger.error({ err: err?.message }, "AI recommendation error");
    res.status(500).json({ error: "AI recommendation failed. Please try again." });
  }
});

router.get("/quotes/:id/ai-recommendation", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const id = parseInt(req.params.id);
  const result = await quoteService.getRecommendation(id, ctx.tenantId);
  if (result === null) return res.status(404).json({ error: "No recommendation generated yet" });
  res.json(result);
});

// ── AI PARSE DOCUMENT (file upload) ─────────────────────────────────────────
router.post("/quotes/parse-document", upload.single("file"), async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });
  const { file } = req;
  const coverageHint = (req.body.coverageHint as string) || "";
  try {
    const result = await quoteService.parseDocumentFile(
      file.buffer,
      file.mimetype,
      file.originalname,
      coverageHint
    );
    res.json(result);
  } catch (err: any) {
    logger.error({ err: err?.message }, "AI parse error");
    res.status(500).json({ error: "AI parsing failed" });
  }
});

// ── AI PARSE DOCUMENT FROM URL ───────────────────────────────────────────────
router.post("/quotes/parse-document-url", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const { url, coverageHint } = req.body;
  if (!url || typeof url !== "string") return res.status(400).json({ error: "No URL provided" });
  try {
    const result = await quoteService.parseDocumentUrl(url, coverageHint ?? "");
    res.json(result);
  } catch (err: any) {
    logger.error({ err: err?.message }, "AI parse-url error");
    res.status(500).json({ error: "Failed to fetch or parse document from URL" });
  }
});

// ── AI PARSE DOCUMENT (streaming SSE) ────────────────────────────────────────
router.post("/quotes/parse-document-stream", upload.single("file"), async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const send = (data: object) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  if (!req.file) {
    send({ type: "error", error: "No file uploaded" });
    res.end();
    return;
  }

  const { file } = req;
  const coverageHint = (req.body.coverageHint as string) || "";
  try {
    const result = await quoteService.parseDocumentFileStream(
      file.buffer,
      file.mimetype,
      file.originalname,
      coverageHint,
      (planCount) => send({ type: "progress", planCount })
    );
    send({ type: "done", ...result });
  } catch (err: any) {
    logger.error({ err: err?.message }, "AI stream parse error");
    send({ type: "error", error: "AI parsing failed" });
  }
  res.end();
});

export default router;
