import { pgTable, serial, text, integer, numeric, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const quoteBenchmarksTable = pgTable("quote_benchmarks", {
  id: serial("id").primaryKey(),
  effectiveDate: text("effective_date"),
  carrier: text("carrier").notNull(),
  planType: text("plan_type").notNull(),
  planName: text("plan_name"),
  fundingType: text("funding_type"),
  groupSize: integer("group_size"),
  groupSizeBand: text("group_size_band"),
  industry: text("industry"),
  state: text("state"),
  county: text("county"),
  ageBandAvg: numeric("age_band_avg", { precision: 5, scale: 1 }),
  tierEeRate: numeric("tier_ee_rate", { precision: 10, scale: 2 }),
  tierEspRate: numeric("tier_esp_rate", { precision: 10, scale: 2 }),
  tierEchRate: numeric("tier_ech_rate", { precision: 10, scale: 2 }),
  tierFamRate: numeric("tier_fam_rate", { precision: 10, scale: 2 }),
  monthlyTotalPremium: numeric("monthly_total_premium", { precision: 12, scale: 2 }),
  rateIncreasePct: numeric("rate_increase_pct", { precision: 6, scale: 2 }),
  brokerId: text("broker_id").notNull(),
  groupId: integer("group_id").notNull(),
  quotePlanId: integer("quote_plan_id").notNull().unique(),
  quoteAnalysisId: integer("quote_analysis_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertQuoteBenchmarkSchema = createInsertSchema(quoteBenchmarksTable).omit({
  id: true,
  createdAt: true,
});

export type InsertQuoteBenchmark = z.infer<typeof insertQuoteBenchmarkSchema>;
export type QuoteBenchmark = typeof quoteBenchmarksTable.$inferSelect;
