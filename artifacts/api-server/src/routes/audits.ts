import { Router, type IRouter } from "express";
import multer from "multer";
import {
  CreateAuditBody,
  GetAuditParams,
  UpdateAuditParams,
  UpdateAuditBody,
  DeleteAuditParams,
  ListAuditsResponse,
  GetAuditResponse,
  UpdateAuditResponse,
  GetRecentAuditsQueryParams,
  GetRecentAuditsResponse,
} from "@workspace/api-zod";
import { auditService } from "../services/auditService";
import { auditLogService } from "../services/auditLogService";
import { runAuditAnalysis } from "../services/auditAnalysisService";
import { auditRepository } from "../repositories/auditRepository";
import { getTenantContext } from "../middleware/tenantContext";
import { logger } from "../lib/logger";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 30 * 1024 * 1024 } });

const router: IRouter = Router();

router.get("/dashboard/recent-audits", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const params = GetRecentAuditsQueryParams.safeParse(req.query);
  const limit = params.success ? (params.data.limit ?? 10) : 10;
  const audits = await auditService.getRecentAudits(ctx.tenantId, limit);
  res.json(GetRecentAuditsResponse.parse(audits));
});

router.get("/dashboard/summary", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const summary = await auditService.getDashboardSummary(ctx.tenantId);
  res.json(summary);
});

router.get("/audits", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const audits = await auditService.listAudits(ctx.tenantId);
  res.json(ListAuditsResponse.parse(audits));
});

router.post("/audits", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const parsed = CreateAuditBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const audit = await auditService.createAudit(ctx.tenantId, ctx.orgId, parsed.data as any);
  if (!audit) { res.status(404).json({ error: "Group not found" }); return; }
  auditLogService.log({ tenantId: ctx.tenantId, orgId: ctx.orgId, userId: ctx.userId, action: "audit.create", resourceType: "audit", resourceId: audit.id, ipAddress: auditLogService.getIp(req) });
  res.status(201).json(GetAuditResponse.parse(audit));
});

router.get("/audits/:id", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const params = GetAuditParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const audit = await auditService.getAudit(params.data.id, ctx.tenantId);
  if (!audit) { res.status(404).json({ error: "Audit not found" }); return; }
  res.json(GetAuditResponse.parse(audit));
});

router.patch("/audits/:id", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const params = UpdateAuditParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const parsed = UpdateAuditBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const audit = await auditService.updateAudit(params.data.id, ctx.tenantId, parsed.data as any);
  if (!audit) { res.status(404).json({ error: "Audit not found" }); return; }
  auditLogService.log({ tenantId: ctx.tenantId, orgId: ctx.orgId, userId: ctx.userId, action: "audit.update", resourceType: "audit", resourceId: params.data.id, ipAddress: auditLogService.getIp(req) });
  res.json(UpdateAuditResponse.parse(audit));
});

router.delete("/audits/:id", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const params = DeleteAuditParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const audit = await auditService.deleteAudit(params.data.id, ctx.tenantId);
  if (!audit) { res.status(404).json({ error: "Audit not found" }); return; }
  auditLogService.log({ tenantId: ctx.tenantId, orgId: ctx.orgId, userId: ctx.userId, action: "audit.delete", resourceType: "audit", resourceId: params.data.id, ipAddress: auditLogService.getIp(req) });
  res.sendStatus(204);
});

router.post(
  "/audits/:id/analyze",
  upload.fields([
    { name: "census", maxCount: 1 },
    { name: "invoice", maxCount: 1 },
  ]),
  async (req, res): Promise<void> => {
    const ctx = getTenantContext(req);
    if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }

    const auditId = parseInt(req.params.id);
    if (isNaN(auditId)) { res.status(400).json({ error: "Invalid audit ID" }); return; }

    const files = req.files as Record<string, Express.Multer.File[]>;
    const censusFile = files?.["census"]?.[0];
    const invoiceFile = files?.["invoice"]?.[0];

    if (!censusFile) { res.status(400).json({ error: "Census file is required" }); return; }
    if (!invoiceFile) { res.status(400).json({ error: "Carrier invoice PDF is required" }); return; }
    if (!invoiceFile.originalname.toLowerCase().endsWith(".pdf") && invoiceFile.mimetype !== "application/pdf") {
      res.status(400).json({ error: "Carrier invoice must be a PDF" }); return;
    }

    try {
      // Pull the audit so we can (a) verify it exists/belongs to the caller,
      // (b) reject running analysis directly on a package (package has no invoice),
      // (c) pass lineOfCoverage into the analyzer for the right prompt.
      const auditRow = await auditService.getAudit(auditId, ctx.tenantId);
      if (!auditRow) { res.status(404).json({ error: "Audit not found" }); return; }
      if (auditRow.isPackage) {
        res.status(400).json({
          error: "Cannot run analysis on a package audit. Open a specific line of coverage and run analysis there.",
        });
        return;
      }
      const result = await runAuditAnalysis(
        auditId,
        ctx.tenantId,
        censusFile.buffer,
        censusFile.originalname,
        invoiceFile.buffer,
        auditRow.lineOfCoverage ?? null,
      );
      res.json(result);
    } catch (err: any) {
      logger.error({ auditId, err: err?.message }, "audit-analyze error");
      res.status(500).json({ error: err.message ?? "Analysis failed" });
    }
  }
);

// Analyze every line in a package using a single shared census + invoice file.
// Server-side loop so the client only makes ONE auth'd request — avoids token
// expiry / Clerk session blips that occur when looping for 60-180s in the browser.
router.post(
  "/audits/:id/analyze-package",
  upload.fields([
    { name: "census", maxCount: 1 },
    { name: "invoice", maxCount: 1 },
  ]),
  async (req, res): Promise<void> => {
    const ctx = getTenantContext(req);
    if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }

    const packageId = parseInt(req.params.id);
    if (isNaN(packageId)) { res.status(400).json({ error: "Invalid audit ID" }); return; }

    const files = req.files as Record<string, Express.Multer.File[]>;
    const censusFile = files?.["census"]?.[0];
    const invoiceFile = files?.["invoice"]?.[0];
    if (!censusFile) { res.status(400).json({ error: "Census file is required" }); return; }
    if (!invoiceFile) { res.status(400).json({ error: "Carrier invoice PDF is required" }); return; }
    if (!invoiceFile.originalname.toLowerCase().endsWith(".pdf") && invoiceFile.mimetype !== "application/pdf") {
      res.status(400).json({ error: "Carrier invoice must be a PDF" }); return;
    }

    try {
      const pkg = await auditService.getAudit(packageId, ctx.tenantId);
      if (!pkg) { res.status(404).json({ error: "Package audit not found" }); return; }
      if (!pkg.isPackage) {
        res.status(400).json({ error: "This endpoint is only for package audits" });
        return;
      }

      const children = await auditRepository.findChildren(packageId, ctx.tenantId);
      if (children.length === 0) {
        res.status(400).json({ error: "Package has no line audits to analyze" });
        return;
      }

      let totalCount = 0;
      const perLine: Array<{ id: number; lineOfCoverage: string | null; count: number }> = [];
      // findChildren returns {audit, group} joined rows — read fields off `.audit`.
      for (const row of children) {
        const childId = row.audit.id;
        const childLine = row.audit.lineOfCoverage ?? null;
        const result = await runAuditAnalysis(
          childId,
          ctx.tenantId,
          censusFile.buffer,
          censusFile.originalname,
          invoiceFile.buffer,
          childLine,
        );
        totalCount += result.count ?? 0;
        perLine.push({ id: childId, lineOfCoverage: childLine, count: result.count ?? 0 });
      }
      res.json({ count: totalCount, lines: perLine });
    } catch (err: any) {
      logger.error({ packageId, err: err?.message }, "audit-analyze-package error");
      res.status(500).json({ error: err.message ?? "Package analysis failed" });
    }
  }
);

export default router;
