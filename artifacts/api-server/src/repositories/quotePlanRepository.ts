import { db } from "@workspace/db";
import { quotePlansTable } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";

type QuotePlanRow = typeof quotePlansTable.$inferSelect;
type QuotePlanInsert = typeof quotePlansTable.$inferInsert;

export const quotePlanRepository = {
  findAllByAnalysis(quoteAnalysisId: number, tenantId: string): Promise<QuotePlanRow[]> {
    return db
      .select()
      .from(quotePlansTable)
      .where(and(eq(quotePlansTable.quoteAnalysisId, quoteAnalysisId), eq(quotePlansTable.brokerUserId, tenantId)))
      .orderBy(quotePlansTable.coverageType, quotePlansTable.planNumber, quotePlansTable.role);
  },

  create(data: Omit<QuotePlanInsert, "id" | "createdAt" | "updatedAt">): Promise<QuotePlanRow> {
    return db.insert(quotePlansTable).values(data).returning().then((rows) => rows[0]);
  },

  update(id: number, tenantId: string, data: Partial<QuotePlanInsert>): Promise<QuotePlanRow | undefined> {
    return db
      .update(quotePlansTable)
      .set(data)
      .where(and(eq(quotePlansTable.id, id), eq(quotePlansTable.brokerUserId, tenantId)))
      .returning()
      .then((rows) => rows[0]);
  },

  delete(id: number, tenantId: string): Promise<QuotePlanRow | undefined> {
    return db
      .delete(quotePlansTable)
      .where(and(eq(quotePlansTable.id, id), eq(quotePlansTable.brokerUserId, tenantId)))
      .returning()
      .then((rows) => rows[0]);
  },

  deleteAllByAnalysis(quoteAnalysisId: number, tenantId: string): Promise<void> {
    return db
      .delete(quotePlansTable)
      .where(and(eq(quotePlansTable.quoteAnalysisId, quoteAnalysisId), eq(quotePlansTable.brokerUserId, tenantId)))
      .then(() => undefined);
  },
};
