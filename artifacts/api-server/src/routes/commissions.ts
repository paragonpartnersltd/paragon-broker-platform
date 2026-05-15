import { Router, type IRouter } from "express";
import {
  CreateCommissionBody,
  UpdateCommissionParams,
  UpdateCommissionBody,
  DeleteCommissionParams,
  ListCommissionsResponse,
  ListCommissionsResponseItem,
  UpdateCommissionResponse,
  GetCommissionSummaryResponse,
} from "@workspace/api-zod";
import { commissionService } from "../services/commissionService";
import { auditLogService } from "../services/auditLogService";
import { getTenantContext } from "../middleware/tenantContext";

const router: IRouter = Router();

router.get("/commissions/summary", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const summary = await commissionService.getSummary(ctx.tenantId);
  res.json(GetCommissionSummaryResponse.parse(summary));
});

router.get("/commissions", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const commissions = await commissionService.listCommissions(ctx.tenantId);
  res.json(ListCommissionsResponse.parse(commissions));
});

router.post("/commissions", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const parsed = CreateCommissionBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const commission = await commissionService.createCommission(ctx.tenantId, ctx.orgId, parsed.data as any);
  if (!commission) { res.status(404).json({ error: "Group not found" }); return; }
  auditLogService.log({ tenantId: ctx.tenantId, orgId: ctx.orgId, userId: ctx.userId, action: "commission.create", resourceType: "commission", resourceId: commission.id, ipAddress: auditLogService.getIp(req) });
  res.status(201).json(ListCommissionsResponseItem.parse(commission));
});

router.post("/commissions/bulk", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const { rows } = req.body ?? {};
  if (!Array.isArray(rows) || rows.length === 0) {
    res.status(400).json({ error: "rows must be a non-empty array" }); return;
  }
  const result = await commissionService.bulkCreate(ctx.tenantId, ctx.orgId, rows);
  auditLogService.log({ tenantId: ctx.tenantId, orgId: ctx.orgId, userId: ctx.userId, action: "commission.bulk_import", resourceType: "commission", resourceId: 0, ipAddress: auditLogService.getIp(req) });
  res.status(201).json(result);
});

router.patch("/commissions/:id", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const params = UpdateCommissionParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const parsed = UpdateCommissionBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const commission = await commissionService.updateCommission(params.data.id, ctx.tenantId, parsed.data as any);
  if (!commission) { res.status(404).json({ error: "Commission not found" }); return; }
  res.json(UpdateCommissionResponse.parse(commission));
});

router.delete("/commissions/:id", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const params = DeleteCommissionParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const commission = await commissionService.deleteCommission(params.data.id, ctx.tenantId);
  if (!commission) { res.status(404).json({ error: "Commission not found" }); return; }
  auditLogService.log({ tenantId: ctx.tenantId, orgId: ctx.orgId, userId: ctx.userId, action: "commission.delete", resourceType: "commission", resourceId: params.data.id, ipAddress: auditLogService.getIp(req) });
  res.sendStatus(204);
});

export default router;
