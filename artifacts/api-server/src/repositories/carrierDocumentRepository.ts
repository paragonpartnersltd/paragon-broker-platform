import { db } from "@workspace/db";
import { carrierDocumentsTable } from "@workspace/db/schema";
import { eq, ilike } from "drizzle-orm";

type Row = typeof carrierDocumentsTable.$inferSelect;
type InsertRow = typeof carrierDocumentsTable.$inferInsert;

// Return rows without the heavy fileData field for list views
type RowMeta = Omit<Row, "fileData">;

export const carrierDocumentRepository = {
  findAllMeta(): Promise<RowMeta[]> {
    return db
      .select({
        id: carrierDocumentsTable.id,
        carrierName: carrierDocumentsTable.carrierName,
        title: carrierDocumentsTable.title,
        category: carrierDocumentsTable.category,
        fileName: carrierDocumentsTable.fileName,
        mimeType: carrierDocumentsTable.mimeType,
        notes: carrierDocumentsTable.notes,
        createdAt: carrierDocumentsTable.createdAt,
        updatedAt: carrierDocumentsTable.updatedAt,
      })
      .from(carrierDocumentsTable)
      .orderBy(carrierDocumentsTable.carrierName, carrierDocumentsTable.title);
  },

  findById(id: number): Promise<Row | undefined> {
    return db
      .select()
      .from(carrierDocumentsTable)
      .where(eq(carrierDocumentsTable.id, id))
      .limit(1)
      .then((rows) => rows[0]);
  },

  create(data: Omit<InsertRow, "id" | "createdAt" | "updatedAt">): Promise<Row> {
    return db
      .insert(carrierDocumentsTable)
      .values(data)
      .returning()
      .then((rows) => rows[0]);
  },

  delete(id: number): Promise<void> {
    return db
      .delete(carrierDocumentsTable)
      .where(eq(carrierDocumentsTable.id, id))
      .then(() => undefined);
  },
};
