import { Router } from "express";
import multer from "multer";
import { rfpService } from "../services/rfpService";
import { auditLogService } from "../services/auditLogService";
import { getTenantContext } from "../middleware/tenantContext";
import { rfpSendRateLimit } from "../middleware/rfpRateLimit";
import {
  ALLOWED_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
  MAX_TOTAL_BYTES,
  MAX_FILES,
  MailAttachment,
} from "../services/graphMailService";
import { logger } from "../lib/logger";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: MAX_FILES, fileSize: MAX_ATTACHMENT_BYTES },
  fileFilter(_req, file, cb) {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type not allowed: ${file.mimetype}`));
    }
  },
});

router.get("/rfp", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const rfps = await rfpService.listRfps(ctx.tenantId);
  res.json(rfps);
});

router.post("/rfp", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const { groupId, groupName, title, coverageTypes, carriers } = req.body ?? {};
  if (typeof groupId !== "number" || !groupName?.trim() || !title?.trim() ||
      !Array.isArray(coverageTypes) || coverageTypes.length === 0 ||
      !Array.isArray(carriers)) {
    return res.status(400).json({ error: "groupId (number), groupName, title, coverageTypes (non-empty array), and carriers (array) are required" });
  }
  const rfp = await rfpService.createRfp(ctx.tenantId, ctx.orgId, req.body);
  if (rfp) {
    auditLogService.log({
      tenantId: ctx.tenantId,
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: "rfp.create",
      resourceType: "rfp",
      resourceId: rfp.id,
      ipAddress: auditLogService.getIp(req),
    });
  }
  res.status(201).json(rfp);
});

router.get("/rfp/:id", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const rfp = await rfpService.getRfp(parseInt(req.params.id), ctx.tenantId);
  if (!rfp) return res.status(404).json({ error: "Not found" });
  res.json(rfp);
});

router.put("/rfp/:id", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const rfp = await rfpService.updateRfp(parseInt(req.params.id), ctx.tenantId, req.body);
  res.json(rfp);
});

router.post(
  "/rfp/:id/send",
  rfpSendRateLimit,
  upload.array("files", MAX_FILES),
  async (req, res) => {
    const ctx = getTenantContext(req);
    if (!ctx) return res.status(401).json({ error: "Unauthorized" });

    const files = req.files as Express.Multer.File[] | undefined;

    const totalBytes = (files ?? []).reduce((sum, f) => sum + f.size, 0);
    if (totalBytes > MAX_TOTAL_BYTES) {
      return res.status(400).json({
        error: `Total attachment size exceeds limit (${Math.round(MAX_TOTAL_BYTES / 1024 / 1024)} MB).`,
      });
    }

    const attachments: MailAttachment[] = (files ?? []).map((f) => ({
      filename: f.originalname,
      contentType: f.mimetype,
      contentBytes: f.buffer.toString("base64"),
    }));

    try {
      const result = await rfpService.sendRfp(
        parseInt(req.params.id),
        ctx.tenantId,
        ctx.userId,
        attachments,
        auditLogService.getIp(req)
      );

      if (!result) return res.status(404).json({ error: "Not found" });

      auditLogService.log({
        tenantId: ctx.tenantId,
        orgId: ctx.orgId,
        userId: ctx.userId,
        action: "rfp.send",
        resourceType: "rfp",
        resourceId: req.params.id,
        ipAddress: auditLogService.getIp(req),
      });

      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Send failed";
      logger.error({ err: msg, rfpId: req.params.id }, "RFP send error");
      res.status(500).json({ error: msg });
    }
  }
);

router.patch("/rfp/:id/carriers/:carrierId", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  const { status, notes } = req.body;
  const carrier = await rfpService.updateCarrierStatus(
    parseInt(req.params.id),
    parseInt(req.params.carrierId),
    ctx.tenantId,
    status,
    notes
  );
  if (!carrier) return res.status(404).json({ error: "Not found" });
  res.json(carrier);
});

router.delete("/rfp/:id", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });
  await rfpService.deleteRfp(parseInt(req.params.id), ctx.tenantId);
  auditLogService.log({
    tenantId: ctx.tenantId,
    orgId: ctx.orgId,
    userId: ctx.userId,
    action: "rfp.delete",
    resourceType: "rfp",
    resourceId: req.params.id,
    ipAddress: auditLogService.getIp(req),
  });
  res.status(204).send();
});

export default router;
