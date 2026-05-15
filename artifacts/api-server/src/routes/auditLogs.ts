import { Router, type IRouter } from "express";
import { auditLogService } from "../services/auditLogService";
import { getTenantContext } from "../middleware/tenantContext";

const router: IRouter = Router();

router.get("/audit-logs", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 100;
    const logs = await auditLogService.listForTenant(ctx.tenantId, limit);
    res.json(logs);
  } catch (err) {
    console.error("Audit logs error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
