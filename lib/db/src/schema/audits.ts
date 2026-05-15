import { pgTable, serial, text, integer, numeric, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const LINES_OF_COVERAGE = [
  "medical",
  "dental",
  "vision",
  "basic_life",
  "vol_life",
  "std",
  "ltd",
  "accident",
  "critical_illness",
  "hospital",
  "other",
] as const;

export type LineOfCoverage = (typeof LINES_OF_COVERAGE)[number];

export const auditsTable = pgTable("audits", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").notNull(),
  parentAuditId: integer("parent_audit_id"),
  lineOfCoverage: text("line_of_coverage"),
  carrier: text("carrier"),
  period: text("period").notNull(),
  type: text("type").notNull().default("membership"),
  status: text("status").notNull().default("pending"),
  findingsCount: integer("findings_count").notNull().default(0),
  overbillingAmount: numeric("overbilling_amount", { precision: 12, scale: 2 }).notNull().default("0"),
  notes: text("notes"),
  brokerUserId: text("broker_user_id").notNull(),
  orgId: text("org_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertAuditSchema = createInsertSchema(auditsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertAudit = z.infer<typeof insertAuditSchema>;
export type Audit = typeof auditsTable.$inferSelect;
