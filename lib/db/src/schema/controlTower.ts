import { pgTable, serial, text, integer, numeric, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const ctCasesTable = pgTable("ct_cases", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id"),
  employerName: text("employer_name").notNull(),
  segment: text("segment").notNull().default("mid_market"),
  effectiveDate: text("effective_date"),
  linesOfBusiness: text("lines_of_business"),
  status: text("status").notNull().default("rfp"),
  assignedRep: text("assigned_rep"),
  threeflowCaseId: text("threeflow_case_id"),
  plansightRfpId: text("plansight_rfp_id"),
  totalLives: integer("total_lives"),
  annualPremium: numeric("annual_premium", { precision: 14, scale: 2 }),
  brokerUserId: text("broker_user_id").notNull(),
  orgId: text("org_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const ctPoliciesTable = pgTable("ct_policies", {
  id: serial("id").primaryKey(),
  caseId: integer("case_id").notNull(),
  carrier: text("carrier").notNull(),
  lob: text("lob").notNull(),
  planName: text("plan_name"),
  policyNumber: text("policy_number"),
  writtenPremium: numeric("written_premium", { precision: 14, scale: 2 }),
  inForcePremium: numeric("in_force_premium", { precision: 14, scale: 2 }),
  effectiveDate: text("effective_date"),
  terminationDate: text("termination_date"),
  carrierConnectPolicyId: text("carrier_connect_policy_id"),
  status: text("status").notNull().default("active"),
  brokerUserId: text("broker_user_id").notNull(),
  orgId: text("org_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const ctCommissionTrackingTable = pgTable("ct_commission_tracking", {
  id: serial("id").primaryKey(),
  policyId: integer("policy_id"),
  caseId: integer("case_id"),
  carrier: text("carrier").notNull(),
  lob: text("lob"),
  period: text("period").notNull(),
  expectedAmount: numeric("expected_amount", { precision: 12, scale: 2 }),
  receivedAmount: numeric("received_amount", { precision: 12, scale: 2 }),
  variance: numeric("variance", { precision: 12, scale: 2 }),
  status: text("status").notNull().default("expected"),
  carrierConnectStmtId: text("carrier_connect_stmt_id"),
  brokerUserId: text("broker_user_id").notNull(),
  orgId: text("org_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const ctExceptionsTable = pgTable("ct_exceptions", {
  id: serial("id").primaryKey(),
  caseId: integer("case_id"),
  policyId: integer("policy_id"),
  exceptionType: text("exception_type").notNull(),
  severity: text("severity").notNull().default("warning"),
  description: text("description").notNull(),
  status: text("status").notNull().default("open"),
  brokerUserId: text("broker_user_id").notNull(),
  orgId: text("org_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
});

export const ctFeedHealthTable = pgTable("ct_feed_health", {
  id: serial("id").primaryKey(),
  source: text("source").notNull(),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  recordsSynced: integer("records_synced").default(0),
  errorsCount: integer("errors_count").default(0),
  healthScore: integer("health_score").default(100),
  brokerUserId: text("broker_user_id").notNull(),
  orgId: text("org_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertCtCaseSchema = createInsertSchema(ctCasesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertCtCase = z.infer<typeof insertCtCaseSchema>;
export type CtCase = typeof ctCasesTable.$inferSelect;

export const insertCtPolicySchema = createInsertSchema(ctPoliciesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertCtPolicy = z.infer<typeof insertCtPolicySchema>;
export type CtPolicy = typeof ctPoliciesTable.$inferSelect;

export const insertCtExceptionSchema = createInsertSchema(ctExceptionsTable).omit({ id: true, createdAt: true, resolvedAt: true });
export type InsertCtException = z.infer<typeof insertCtExceptionSchema>;
export type CtException = typeof ctExceptionsTable.$inferSelect;

export const insertCtFeedHealthSchema = createInsertSchema(ctFeedHealthTable).omit({ id: true, createdAt: true });
export type InsertCtFeedHealth = z.infer<typeof insertCtFeedHealthSchema>;
export type CtFeedHealth = typeof ctFeedHealthTable.$inferSelect;
