import { Router } from "express";
import { getAuth } from "@clerk/express";
import { benchmarkService } from "../services/benchmarkService";
import { userProfileService } from "../services/userProfileService";
import { getTenantContext } from "../middleware/tenantContext";
import { db, quoteAnalysesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router = Router();

router.get("/quotes/:analysisId/benchmarks", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });

  try {
    const analysisId = Number(req.params.analysisId);
    if (isNaN(analysisId)) return res.status(400).json({ error: "Invalid analysis ID" });

    const analysis = await db
      .select()
      .from(quoteAnalysesTable)
      .where(and(eq(quoteAnalysesTable.id, analysisId), eq(quoteAnalysesTable.brokerUserId, ctx.tenantId)))
      .then((rows) => rows[0]);
    if (!analysis) return res.status(404).json({ error: "Not found" });

    const results = await benchmarkService.getBenchmarksForAnalysis(analysisId);
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/admin/benchmarks/pool", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const profile = await userProfileService.getProfile(userId);
    if (!profile || profile.role !== "admin") return res.status(403).json({ error: "Forbidden" });
    const pool = await benchmarkService.getFullPool();
    res.json(pool);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
