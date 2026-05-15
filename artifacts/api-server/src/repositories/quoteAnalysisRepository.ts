import { db } from "@workspace/db";
import { quoteAnalysesTable } from "@workspace/db/schema";
import { eq, and, desc } from "drizzle-orm";

type QuoteAnalysisRow = typeof quoteAnalysesTable.$inferSelect;
type QuoteAnalysisInsert = typeof quoteAnalysesTable.$inferInsert;

export const quoteAnalysisRepository = {
  findAll(tenantId: string): Promise<QuoteAnalysisRow[]> {
    return db
      .select()
      .from(quoteAnalysesTable)
      .where(eq(quoteAnalysesTable.brokerUserId, tenantId))
      .orderBy(desc(quoteAnalysesTable.createdAt));
  },

  findById(id: number, tenantId: string): Promise<QuoteAnalysisRow | undefined> {
    return db
      .select()
      .from(quoteAnalysesTable)
      .where(and(eq(quoteAnalysesTable.id, id), eq(quoteAnalysesTable.brokerUserId, tenantId)))
      .then((rows) => rows[0]);
  },

  create(data: Omit<QuoteAnalysisInsert, "id" | "createdAt" | "updatedAt">): Promise<QuoteAnalysisRow> {
    return db.insert(quoteAnalysesTable).values(data).returning().then((rows) => rows[0]);
  },

  update(id: number, tenantId: string, data: Partial<QuoteAnalysisInsert>): Promise<QuoteAnalysisRow | undefined> {
    return db
      .update(quoteAnalysesTable)
      .set(data)
      .where(and(eq(quoteAnalysesTable.id, id), eq(quoteAnalysesTable.brokerUserId, tenantId)))
      .returning()
      .then((rows) => rows[0]);
  },

  delete(id: number, tenantId: string): Promise<QuoteAnalysisRow | undefined> {
    return db
      .delete(quoteAnalysesTable)
      .where(and(eq(quoteAnalysesTable.id, id), eq(quoteAnalysesTable.brokerUserId, tenantId)))
      .returning()
      .then((rows) => rows[0]);
  },
};
