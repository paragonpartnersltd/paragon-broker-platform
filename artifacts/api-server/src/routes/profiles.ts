import { Router } from "express";
import { getAuth } from "@clerk/express";
import { userProfileService } from "../services/userProfileService";
import { db, agenciesTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

router.get("/profiles/me", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    let profile = await userProfileService.getProfile(userId);
    if (!profile) {
      profile = await userProfileService.upsertOnLogin(userId);
    } else {
      await userProfileService.upsertOnLogin(userId, profile.name ?? undefined, profile.email ?? undefined);
      profile = await userProfileService.getProfile(userId) ?? profile;
    }
    // Resolve linked agency record for branding
    let agency: { id: number; name: string; logoDataUrl: string | null; brandPrimary: string | null; brandSecondary: string | null } | null = null;
    if (profile.agencyId) {
      const [row] = await db.select({
        id: agenciesTable.id,
        name: agenciesTable.name,
        logoDataUrl: agenciesTable.logoDataUrl,
        brandPrimary: agenciesTable.brandPrimary,
        brandSecondary: agenciesTable.brandSecondary,
      }).from(agenciesTable).where(eq(agenciesTable.id, profile.agencyId));
      agency = row ?? null;
    }
    res.json({ ...profile, agency });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/profiles/me", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const { name, email } = req.body;
    const updated = await userProfileService.updateProfile(userId, { name, email });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/admin/users", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const profile = await userProfileService.getProfile(userId);
    if (!profile || profile.role !== "admin") return res.status(403).json({ error: "Forbidden" });
    const users = await userProfileService.getAllProfiles();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/admin/users/:clerkUserId", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const profile = await userProfileService.getProfile(userId);
    if (!profile || profile.role !== "admin") return res.status(403).json({ error: "Forbidden" });

    const { role, territory, assignedRepId, agencyName, agencyLogoUrl, agencyId } = req.body;
    const validRoles = ["broker", "account_manager", "rep", "admin"];
    if (role !== undefined && !validRoles.includes(role)) {
      return res.status(400).json({ error: `Invalid role. Must be one of: ${validRoles.join(", ")}` });
    }
    const updatePayload: Record<string, unknown> = {};
    if (role !== undefined) updatePayload.role = role;
    if (territory !== undefined) updatePayload.territory = territory;
    if (assignedRepId !== undefined) updatePayload.assignedRepId = assignedRepId;
    if (agencyName !== undefined) updatePayload.agencyName = agencyName;
    if (agencyLogoUrl !== undefined) updatePayload.agencyLogoUrl = agencyLogoUrl;
    // When assigning an agency by ID, auto-sync name and logo from the record
    if (agencyId !== undefined) {
      updatePayload.agencyId = agencyId ?? null;
      if (agencyId) {
        const [ag] = await db.select().from(agenciesTable).where(eq(agenciesTable.id, agencyId));
        if (ag) {
          updatePayload.agencyName = ag.name;
          updatePayload.agencyLogoUrl = ag.logoDataUrl ?? null;
        }
      } else {
        updatePayload.agencyName = null;
        updatePayload.agencyLogoUrl = null;
      }
    }
    const updated = await userProfileService.updateProfile(req.params.clerkUserId, updatePayload as any);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/rep/dashboard", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const profile = await userProfileService.getProfile(userId);
    if (!profile || !["rep", "admin"].includes(profile.role)) return res.status(403).json({ error: "Forbidden" });
    const repId = profile.role === "admin" && req.query.repId ? String(req.query.repId) : userId;
    const brokers = await userProfileService.getRepBrokers(repId);
    res.json(brokers);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/rep/pipeline", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const profile = await userProfileService.getProfile(userId);
    if (!profile || !["rep", "admin"].includes(profile.role)) return res.status(403).json({ error: "Forbidden" });
    const repId = profile.role === "admin" && req.query.repId ? String(req.query.repId) : userId;
    const pipeline = await userProfileService.getRepPipeline(repId);
    res.json(pipeline);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/rep/flags", async (req, res) => {
  const { userId } = getAuth(req);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  try {
    const profile = await userProfileService.getProfile(userId);
    if (!profile || !["rep", "admin"].includes(profile.role)) return res.status(403).json({ error: "Forbidden" });
    const repId = profile.role === "admin" && req.query.repId ? String(req.query.repId) : userId;
    const flags = await userProfileService.getActivityFlags(repId);
    res.json(flags);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
