import { Router } from "express";
import { getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { agenciesTable } from "@workspace/db";
import { userProfileService } from "../services/userProfileService";
import { eq } from "drizzle-orm";

const router = Router();

async function requireAdmin(req: any, res: any): Promise<boolean> {
  const { userId } = getAuth(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return false; }
  const profile = await userProfileService.getProfile(userId);
  if (!profile || profile.role !== "admin") { res.status(403).json({ error: "Forbidden" }); return false; }
  return true;
}

router.get("/agencies", async (req, res): Promise<void> => {
  if (!await requireAdmin(req, res)) return;
  try {
    const rows = await db.select().from(agenciesTable).orderBy(agenciesTable.name);
    res.json(rows);
  } catch {
    res.status(500).json({ error: "Failed to fetch agencies" });
  }
});

router.post("/agencies", async (req, res): Promise<void> => {
  if (!await requireAdmin(req, res)) return;
  try {
    const { name, street, city, state, zip, logoDataUrl, brandPrimary, brandSecondary, notes } = req.body as {
      name: string; street?: string; city?: string; state?: string; zip?: string;
      logoDataUrl?: string; brandPrimary?: string; brandSecondary?: string; notes?: string;
    };
    const t = (v?: string | null) => (v ? v.trim() : null);
    if (!name?.trim()) { res.status(400).json({ error: "name is required" }); return; }
    const [row] = await db.insert(agenciesTable).values({
      name: name.trim(),
      street: t(street),
      city: t(city),
      state: t(state),
      zip: t(zip),
      logoDataUrl: logoDataUrl || null,
      brandPrimary: t(brandPrimary),
      brandSecondary: t(brandSecondary),
      notes: t(notes),
    }).returning();
    res.status(201).json(row);
  } catch {
    res.status(500).json({ error: "Failed to create agency" });
  }
});

router.put("/agencies/:id", async (req, res): Promise<void> => {
  if (!await requireAdmin(req, res)) return;
  try {
    const id = parseInt(req.params.id, 10);
    const { name, street, city, state, zip, logoDataUrl, brandPrimary, brandSecondary, notes } = req.body as {
      name?: string; street?: string; city?: string; state?: string; zip?: string;
      logoDataUrl?: string; brandPrimary?: string; brandSecondary?: string; notes?: string;
    };
    const t = (v?: string | null) => (v ? v.trim() : null);
    type AgencyUpdate = Partial<typeof agenciesTable.$inferInsert>;
    const updates: AgencyUpdate = {};
    if (name !== undefined) updates.name = (name ?? "").trim();
    if (street !== undefined) updates.street = t(street);
    if (city !== undefined) updates.city = t(city);
    if (state !== undefined) updates.state = t(state);
    if (zip !== undefined) updates.zip = t(zip);
    if (logoDataUrl !== undefined) updates.logoDataUrl = logoDataUrl || null;
    if (brandPrimary !== undefined) updates.brandPrimary = t(brandPrimary);
    if (brandSecondary !== undefined) updates.brandSecondary = t(brandSecondary);
    if (notes !== undefined) updates.notes = t(notes);
    if (Object.keys(updates).length === 0) { res.status(400).json({ error: "No fields to update" }); return; }
    const [row] = await db.update(agenciesTable).set(updates).where(eq(agenciesTable.id, id)).returning();
    if (!row) { res.status(404).json({ error: "Agency not found" }); return; }
    res.json(row);
  } catch (err) {
    req.log.error({ err }, "Failed to update agency");
    res.status(500).json({ error: "Failed to update agency" });
  }
});

router.delete("/agencies/:id", async (req, res): Promise<void> => {
  if (!await requireAdmin(req, res)) return;
  try {
    const id = parseInt(req.params.id, 10);
    await db.delete(agenciesTable).where(eq(agenciesTable.id, id));
    res.status(204).end();
  } catch {
    res.status(500).json({ error: "Failed to delete agency" });
  }
});

export default router;
