import { db } from "@workspace/db";
import { rfpEmailAuditLogTable, InsertRfpEmailAuditLog } from "@workspace/db/schema";

export const rfpEmailAuditRepository = {
  async insert(entry: InsertRfpEmailAuditLog) {
    const [row] = await db.insert(rfpEmailAuditLogTable).values(entry).returning();
    return row;
  },
};
