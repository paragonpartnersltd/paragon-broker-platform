import { db } from "@workspace/db";
import { carrierContactsTable } from "@workspace/db/schema";
import { eq, ilike } from "drizzle-orm";

type Row = typeof carrierContactsTable.$inferSelect;
type InsertRow = typeof carrierContactsTable.$inferInsert;

export const carrierContactRepository = {
  findAll(): Promise<Row[]> {
    return db.select().from(carrierContactsTable).orderBy(carrierContactsTable.carrierName);
  },

  findByCarrier(carrierName: string): Promise<Row[]> {
    return db
      .select()
      .from(carrierContactsTable)
      .where(ilike(carrierContactsTable.carrierName, `%${carrierName.trim()}%`))
      .orderBy(carrierContactsTable.carrierName);
  },

  create(data: Omit<InsertRow, "id" | "createdAt" | "updatedAt">): Promise<Row> {
    return db
      .insert(carrierContactsTable)
      .values(data)
      .returning()
      .then((rows) => rows[0]);
  },

  update(id: number, data: Partial<Omit<InsertRow, "id" | "createdAt" | "updatedAt">>): Promise<Row> {
    return db
      .update(carrierContactsTable)
      .set(data)
      .where(eq(carrierContactsTable.id, id))
      .returning()
      .then((rows) => rows[0]);
  },

  delete(id: number): Promise<void> {
    return db
      .delete(carrierContactsTable)
      .where(eq(carrierContactsTable.id, id))
      .then(() => undefined);
  },
};
