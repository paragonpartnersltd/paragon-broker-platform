import { pgTable, serial, text, integer, numeric, timestamp, json, boolean, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const quoteStatusEnum = pgEnum("quote_status", ["draft", "complete"]);
export const quotePlanRoleEnum = pgEnum("quote_plan_role", ["current", "alternative1", "alternative2"]);
export const quoteCoverageTypeEnum = pgEnum("quote_coverage_type", [
  "dental", "vision", "life", "std", "ltd",
  "vol_life", "vol_ci", "vol_accident", "vol_hospital", "other"
]);

export const quoteAnalysesTable = pgTable("quote_analyses", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").notNull(),
  groupName: text("group_name").notNull(),
  title: text("title").notNull(),
  effectiveDate: text("effective_date"),
  coverageTypes: json("coverage_types").$type<string[]>().default([]),
  status: text("status").notNull().default("draft"),
  brokerUserId: text("broker_user_id").notNull(),
  orgId: text("org_id"),
  brokerName: text("broker_name"),
  brokerageName: text("brokerage_name"),
  analystName: text("analyst_name"),
  noCurrentCarrier: boolean("no_current_carrier").default(false),
  aiRecommendation: json("ai_recommendation").$type<Record<string, unknown> | null>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const quotePlansTable = pgTable("quote_plans", {
  id: serial("id").primaryKey(),
  quoteAnalysisId: integer("quote_analysis_id").notNull(),
  role: text("role").notNull(),
  coverageType: text("coverage_type").notNull(),
  planNumber: integer("plan_number").notNull().default(1),
  carrier: text("carrier").notNull(),
  planType: text("plan_type"),
  planData: json("plan_data").$type<Record<string, unknown>>().default({}),
  tiers: json("tiers").$type<Record<string, { count: number; currentRate: number | null; renewalRate: number | null; proposedRate: number | null }>>().default({}),
  monthlyPremiumCurrent: numeric("monthly_premium_current", { precision: 12, scale: 2 }),
  monthlyPremiumRenewal: numeric("monthly_premium_renewal", { precision: 12, scale: 2 }),
  monthlyPremiumProposed: numeric("monthly_premium_proposed", { precision: 12, scale: 2 }),
  annualPremiumCurrent: numeric("annual_premium_current", { precision: 12, scale: 2 }),
  annualPremiumRenewal: numeric("annual_premium_renewal", { precision: 12, scale: 2 }),
  annualPremiumProposed: numeric("annual_premium_proposed", { precision: 12, scale: 2 }),
  rateGuarantee: text("rate_guarantee"),
  sourceDocumentName: text("source_document_name"),
  isSelected: boolean("is_selected").default(false),
  brokerUserId: text("broker_user_id").notNull(),
  orgId: text("org_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertQuoteAnalysisSchema = createInsertSchema(quoteAnalysesTable).omit({ id: true, createdAt: true, updatedAt: true });
export const insertQuotePlanSchema = createInsertSchema(quotePlansTable).omit({ id: true, createdAt: true, updatedAt: true });

export type InsertQuoteAnalysis = z.infer<typeof insertQuoteAnalysisSchema>;
export type QuoteAnalysis = typeof quoteAnalysesTable.$inferSelect;
export type InsertQuotePlan = z.infer<typeof insertQuotePlanSchema>;
export type QuotePlan = typeof quotePlansTable.$inferSelect;
