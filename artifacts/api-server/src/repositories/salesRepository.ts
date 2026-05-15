import { db, salesAnalysesTable, groupsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

type SaleRow = typeof salesAnalysesTable.$inferSelect;
type SaleInsert = typeof salesAnalysesTable.$inferInsert;

export const salesRepository = {
  findAll(tenantId: string) {
    return db
      .select({ sale: salesAnalysesTable, group: groupsTable })
      .from(salesAnalysesTable)
      .leftJoin(groupsTable, eq(salesAnalysesTable.groupId, groupsTable.id))
      .where(eq(salesAnalysesTable.brokerUserId, tenantId))
      .orderBy(salesAnalysesTable.createdAt);
  },

  findById(id: number, tenantId: string) {
    return db
      .select({ sale: salesAnalysesTable, group: groupsTable })
      .from(salesAnalysesTable)
      .leftJoin(groupsTable, eq(salesAnalysesTable.groupId, groupsTable.id))
      .where(and(eq(salesAnalysesTable.id, id), eq(salesAnalysesTable.brokerUserId, tenantId)))
      .then((rows) => rows[0]);
  },

  create(data: Omit<SaleInsert, "id" | "createdAt" | "updatedAt">): Promise<SaleRow> {
    return db.insert(salesAnalysesTable).values(data).returning().then((rows) => rows[0]);
  },

  delete(id: number, tenantId: string): Promise<SaleRow | undefined> {
    return db
      .delete(salesAnalysesTable)
      .where(and(eq(salesAnalysesTable.id, id), eq(salesAnalysesTable.brokerUserId, tenantId)))
      .returning()
      .then((rows) => rows[0]);
  },
};
