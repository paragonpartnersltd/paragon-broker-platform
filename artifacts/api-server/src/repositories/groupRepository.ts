import { db, groupsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

type GroupRow = typeof groupsTable.$inferSelect;
type GroupInsert = typeof groupsTable.$inferInsert;

export const groupRepository = {
  findAll(tenantId: string): Promise<GroupRow[]> {
    return db.select().from(groupsTable).where(eq(groupsTable.brokerUserId, tenantId));
  },

  findById(id: number, tenantId: string): Promise<GroupRow | undefined> {
    return db
      .select()
      .from(groupsTable)
      .where(and(eq(groupsTable.id, id), eq(groupsTable.brokerUserId, tenantId)))
      .then((rows) => rows[0]);
  },

  findByIdAny(id: number): Promise<GroupRow | undefined> {
    return db
      .select()
      .from(groupsTable)
      .where(eq(groupsTable.id, id))
      .then((rows) => rows[0]);
  },

  create(data: Omit<GroupInsert, "id" | "createdAt" | "updatedAt">): Promise<GroupRow> {
    return db.insert(groupsTable).values(data).returning().then((rows) => rows[0]);
  },

  update(id: number, tenantId: string, data: Partial<GroupInsert>): Promise<GroupRow | undefined> {
    return db
      .update(groupsTable)
      .set(data)
      .where(and(eq(groupsTable.id, id), eq(groupsTable.brokerUserId, tenantId)))
      .returning()
      .then((rows) => rows[0]);
  },

  delete(id: number, tenantId: string): Promise<GroupRow | undefined> {
    return db
      .delete(groupsTable)
      .where(and(eq(groupsTable.id, id), eq(groupsTable.brokerUserId, tenantId)))
      .returning()
      .then((rows) => rows[0]);
  },
};
