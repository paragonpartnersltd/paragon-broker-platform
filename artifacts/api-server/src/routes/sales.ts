import { Router, type IRouter } from "express";
import {
  CreateSalesAnalysisBody,
  GetSalesAnalysisParams,
  DeleteSalesAnalysisParams,
  ListSalesAnalysesResponse,
  GetSalesAnalysisResponse,
} from "@workspace/api-zod";
import { salesService } from "../services/salesService";
import { auditLogService } from "../services/auditLogService";
import { getTenantContext } from "../middleware/tenantContext";

const router: IRouter = Router();

router.get("/sales", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const sales = await salesService.listSales(ctx.tenantId);
  res.json(ListSalesAnalysesResponse.parse(sales));
});

router.post("/sales", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const parsed = CreateSalesAnalysisBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const sale = await salesService.createSale(ctx.tenantId, ctx.orgId, parsed.data as any);
  if (!sale) { res.status(404).json({ error: "Group not found" }); return; }
  auditLogService.log({ tenantId: ctx.tenantId, orgId: ctx.orgId, userId: ctx.userId, action: "sale.create", resourceType: "sale", resourceId: sale.id, ipAddress: auditLogService.getIp(req) });
  res.status(201).json(GetSalesAnalysisResponse.parse(sale));
});

router.get("/sales/:id", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const params = GetSalesAnalysisParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const sale = await salesService.getSale(params.data.id, ctx.tenantId);
  if (!sale) { res.status(404).json({ error: "Sales analysis not found" }); return; }
  res.json(GetSalesAnalysisResponse.parse(sale));
});

router.delete("/sales/:id", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const params = DeleteSalesAnalysisParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const sale = await salesService.deleteSale(params.data.id, ctx.tenantId);
  if (!sale) { res.status(404).json({ error: "Sales analysis not found" }); return; }
  auditLogService.log({ tenantId: ctx.tenantId, orgId: ctx.orgId, userId: ctx.userId, action: "sale.delete", resourceType: "sale", resourceId: params.data.id, ipAddress: auditLogService.getIp(req) });
  res.sendStatus(204);
});

export default router;
