import { db, findingsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

type FindingRow = typeof findingsTable.$inferSelect;
type FindingInsert = typeof findingsTable.$inferInsert;

export const findingRepository = {
  findAllByAudit(auditId: number): Promise<FindingRow[]> {
    return db
      .select()
      .from(findingsTable)
      .where(eq(findingsTable.auditId, auditId))
      .orderBy(findingsTable.createdAt);
  },

  create(data: Omit<FindingInsert, "id" | "createdAt">): Promise<FindingRow> {
    return db.insert(findingsTable).values(data).returning().then((rows) => rows[0]);
  },

  delete(id: number, auditId: number): Promise<FindingRow | undefined> {
    return db
      .delete(findingsTable)
      .where(and(eq(findingsTable.id, id), eq(findingsTable.auditId, auditId)))
      .returning()
      .then((rows) => rows[0]);
  },
};
