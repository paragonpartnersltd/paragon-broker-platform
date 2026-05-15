import { db } from "@workspace/db";
import { benefitGuidesTable } from "@workspace/db/schema";
import { eq, and, desc } from "drizzle-orm";

type BenefitGuideRow = typeof benefitGuidesTable.$inferSelect;
type BenefitGuideInsert = typeof benefitGuidesTable.$inferInsert;

export const benefitGuideRepository = {
  findAll(tenantId: string): Promise<BenefitGuideRow[]> {
    return db
      .select()
      .from(benefitGuidesTable)
      .where(eq(benefitGuidesTable.brokerUserId, tenantId))
      .orderBy(desc(benefitGuidesTable.updatedAt));
  },

  findById(id: number, tenantId: string): Promise<BenefitGuideRow | undefined> {
    return db
      .select()
      .from(benefitGuidesTable)
      .where(and(eq(benefitGuidesTable.id, id), eq(benefitGuidesTable.brokerUserId, tenantId)))
      .then((rows) => rows[0]);
  },

  create(data: Omit<BenefitGuideInsert, "id" | "createdAt" | "updatedAt">): Promise<BenefitGuideRow> {
    return db.insert(benefitGuidesTable).values(data).returning().then((rows) => rows[0]);
  },

  update(id: number, tenantId: string, data: Partial<BenefitGuideInsert>): Promise<BenefitGuideRow | undefined> {
    return db
      .update(benefitGuidesTable)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(benefitGuidesTable.id, id), eq(benefitGuidesTable.brokerUserId, tenantId)))
      .returning()
      .then((rows) => rows[0]);
  },

  delete(id: number, tenantId: string): Promise<void> {
    return db
      .delete(benefitGuidesTable)
      .where(and(eq(benefitGuidesTable.id, id), eq(benefitGuidesTable.brokerUserId, tenantId)))
      .then(() => undefined);
  },
};
