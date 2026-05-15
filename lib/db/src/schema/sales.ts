import { pgTable, serial, text, integer, numeric, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const salesAnalysesTable = pgTable("sales_analyses", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").notNull(),
  title: text("title").notNull(),
  renewalCarrier: text("renewal_carrier").notNull(),
  renewalPremium: numeric("renewal_premium", { precision: 12, scale: 2 }),
  alternativeCarrier: text("alternative_carrier"),
  alternativePremium: numeric("alternative_premium", { precision: 12, scale: 2 }),
  memberCount: integer("member_count"),
  savings: numeric("savings", { precision: 12, scale: 2 }),
  notes: text("notes"),
  brokerUserId: text("broker_user_id").notNull(),
  orgId: text("org_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertSalesAnalysisSchema = createInsertSchema(salesAnalysesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertSalesAnalysis = z.infer<typeof insertSalesAnalysisSchema>;
export type SalesAnalysis = typeof salesAnalysesTable.$inferSelect;
