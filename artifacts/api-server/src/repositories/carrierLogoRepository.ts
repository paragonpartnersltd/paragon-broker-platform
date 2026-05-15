import { db } from "@workspace/db";
import { carrierLogosTable } from "@workspace/db/schema";
import { eq, ilike } from "drizzle-orm";

type CarrierLogoRow = typeof carrierLogosTable.$inferSelect;

export const carrierLogoRepository = {
  findAll(): Promise<CarrierLogoRow[]> {
    return db.select().from(carrierLogosTable).orderBy(carrierLogosTable.carrierName);
  },

  findByNameInsensitive(carrierName: string): Promise<CarrierLogoRow | undefined> {
    return db
      .select()
      .from(carrierLogosTable)
      .where(ilike(carrierLogosTable.carrierName, carrierName.trim()))
      .limit(1)
      .then((rows) => rows[0]);
  },

  create(carrierName: string, logoDataUrl: string): Promise<CarrierLogoRow> {
    return db
      .insert(carrierLogosTable)
      .values({ carrierName: carrierName.trim(), logoDataUrl })
      .returning()
      .then((rows) => rows[0]);
  },

  update(id: number, carrierName: string, logoDataUrl: string): Promise<CarrierLogoRow> {
    return db
      .update(carrierLogosTable)
      .set({ logoDataUrl, carrierName: carrierName.trim() })
      .where(eq(carrierLogosTable.id, id))
      .returning()
      .then((rows) => rows[0]);
  },

  delete(id: number): Promise<void> {
    return db
      .delete(carrierLogosTable)
      .where(eq(carrierLogosTable.id, id))
      .then(() => undefined);
  },
};
