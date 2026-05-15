import { Router, type IRouter } from "express";
import { controlTowerService } from "../services/controlTowerService";
import { getTenantContext } from "../middleware/tenantContext";
import { userProfileService } from "../services/userProfileService";
import { logger } from "../lib/logger";

type UserRole = "broker" | "account_manager" | "rep" | "admin";

async function getUserRole(userId: string): Promise<UserRole> {
  const profile = await userProfileService.getProfile(userId);
  return (profile?.role as UserRole) ?? "broker";
}

const router: IRouter = Router();

router.get("/control-tower/summary", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const role = await getUserRole(ctx.userId);
    const summary = await controlTowerService.getSummary(ctx.tenantId);

    if (role === "account_manager") {
      summary.pipelineValue = 0;
      summary.commissionYTD = 0;
      summary.commissionExpected = 0;
      summary.totalPremium = 0;
    } else if (role === "broker") {
      summary.pipelineValue = 0;
    }

    res.json(summary);
  } catch (err) {
    logger.error({ err }, "control-tower summary error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/control-tower/funnel", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const role = await getUserRole(ctx.userId);
    if (role === "broker" || role === "account_manager") {
      res.json([]);
      return;
    }
    const funnel = await controlTowerService.getFunnel(ctx.tenantId);
    res.json(funnel);
  } catch (err) {
    logger.error({ err }, "control-tower funnel error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/control-tower/carrier-leaderboard", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const role = await getUserRole(ctx.userId);
    if (role === "account_manager") {
      res.json([]);
      return;
    }
    const leaderboard = await controlTowerService.getCarrierLeaderboard(ctx.tenantId);
    res.json(leaderboard);
  } catch (err) {
    logger.error({ err }, "control-tower carrier-leaderboard error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/control-tower/exceptions", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const exceptions = await controlTowerService.getExceptions(ctx.tenantId);
    res.json(exceptions);
  } catch (err) {
    logger.error({ err }, "control-tower exceptions error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/control-tower/renewals", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const role = await getUserRole(ctx.userId);
    const renewals = await controlTowerService.getRenewals(ctx.tenantId);

    if (role === "account_manager") {
      res.json(renewals.map((r) => ({ ...r, annualPremium: 0 })));
      return;
    }

    res.json(renewals);
  } catch (err) {
    logger.error({ err }, "control-tower renewals error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/renewals", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const role = await getUserRole(ctx.userId);
    const daysAhead = req.query.daysAhead ? parseInt(req.query.daysAhead as string, 10) : undefined;
    const renewals = await controlTowerService.getAllRenewals(ctx.tenantId, daysAhead);

    if (role === "account_manager") {
      res.json(renewals.map((r) => ({ ...r, annualPremium: 0 })));
      return;
    }

    res.json(renewals);
  } catch (err) {
    logger.error({ err }, "renewals error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/control-tower/feed-health", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const feedHealth = await controlTowerService.getFeedHealth(ctx.tenantId);
    res.json(feedHealth);
  } catch (err) {
    logger.error({ err }, "control-tower feed-health error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/control-tower/seed", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const role = await getUserRole(ctx.userId);
    if (role === "account_manager" || role === "rep") {
      res.status(403).json({ error: "Only admins and brokers can seed data" });
      return;
    }
    const { seedControlTowerData } = await import("../services/controlTowerSeed");
    await seedControlTowerData(ctx.tenantId);
    res.json({ success: true, message: "Control tower demo data seeded successfully" });
  } catch (err) {
    logger.error({ err }, "control-tower seed error");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
