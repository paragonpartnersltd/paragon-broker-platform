import { db } from "@workspace/db";
import { rfpSubmissionsTable, rfpSubmissionCarriersTable } from "@workspace/db/schema";
import { eq, and, desc, inArray } from "drizzle-orm";

export const rfpRepository = {
  async findAll(tenantId: string) {
    const rfps = await db
      .select()
      .from(rfpSubmissionsTable)
      .where(eq(rfpSubmissionsTable.brokerUserId, tenantId))
      .orderBy(desc(rfpSubmissionsTable.createdAt));

    if (rfps.length === 0) return [];

    const carriers = await db
      .select()
      .from(rfpSubmissionCarriersTable)
      .where(inArray(rfpSubmissionCarriersTable.rfpSubmissionId, rfps.map(r => r.id)));

    return rfps.map(rfp => ({
      ...rfp,
      carriers: carriers.filter(c => c.rfpSubmissionId === rfp.id),
    }));
  },

  async findById(id: number, tenantId: string) {
    const [rfp] = await db
      .select()
      .from(rfpSubmissionsTable)
      .where(and(eq(rfpSubmissionsTable.id, id), eq(rfpSubmissionsTable.brokerUserId, tenantId)));
    if (!rfp) return null;

    const carriers = await db
      .select()
      .from(rfpSubmissionCarriersTable)
      .where(eq(rfpSubmissionCarriersTable.rfpSubmissionId, id))
      .orderBy(rfpSubmissionCarriersTable.carrierName);

    return { ...rfp, carriers };
  },

  async create(data: typeof rfpSubmissionsTable.$inferInsert) {
    const [row] = await db.insert(rfpSubmissionsTable).values(data).returning();
    return row;
  },

  async update(id: number, tenantId: string, data: Partial<typeof rfpSubmissionsTable.$inferInsert>) {
    const [row] = await db
      .update(rfpSubmissionsTable)
      .set(data)
      .where(and(eq(rfpSubmissionsTable.id, id), eq(rfpSubmissionsTable.brokerUserId, tenantId)))
      .returning();
    return row;
  },

  async delete(id: number, tenantId: string) {
    await db.delete(rfpSubmissionCarriersTable).where(eq(rfpSubmissionCarriersTable.rfpSubmissionId, id));
    await db.delete(rfpSubmissionsTable).where(and(eq(rfpSubmissionsTable.id, id), eq(rfpSubmissionsTable.brokerUserId, tenantId)));
  },

  async createCarrier(data: typeof rfpSubmissionCarriersTable.$inferInsert) {
    const [row] = await db.insert(rfpSubmissionCarriersTable).values(data).returning();
    return row;
  },

  async createCarriers(rows: (typeof rfpSubmissionCarriersTable.$inferInsert)[]) {
    if (rows.length === 0) return [];
    return db.insert(rfpSubmissionCarriersTable).values(rows).returning();
  },

  async updateCarrier(id: number, data: Partial<typeof rfpSubmissionCarriersTable.$inferInsert>) {
    const [row] = await db
      .update(rfpSubmissionCarriersTable)
      .set(data)
      .where(eq(rfpSubmissionCarriersTable.id, id))
      .returning();
    return row;
  },

  async deleteCarriersByRfp(rfpId: number) {
    await db.delete(rfpSubmissionCarriersTable).where(eq(rfpSubmissionCarriersTable.rfpSubmissionId, rfpId));
  },
};
