import { db, quoteBenchmarksTable, type InsertQuoteBenchmark } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";

type BenchmarkRow = typeof quoteBenchmarksTable.$inferSelect;

export const benchmarkRepository = {
  upsertByPlan(data: InsertQuoteBenchmark): Promise<BenchmarkRow> {
    return db
      .insert(quoteBenchmarksTable)
      .values(data)
      .onConflictDoUpdate({
        target: quoteBenchmarksTable.quotePlanId,
        set: {
          effectiveDate: data.effectiveDate,
          carrier: data.carrier,
          planType: data.planType,
          planName: data.planName,
          fundingType: data.fundingType,
          groupSize: data.groupSize,
          groupSizeBand: data.groupSizeBand,
          industry: data.industry,
          state: data.state,
          county: data.county,
          ageBandAvg: data.ageBandAvg,
          tierEeRate: data.tierEeRate,
          tierEspRate: data.tierEspRate,
          tierEchRate: data.tierEchRate,
          tierFamRate: data.tierFamRate,
          monthlyTotalPremium: data.monthlyTotalPremium,
          rateIncreasePct: data.rateIncreasePct,
        },
      })
      .returning()
      .then((rows) => rows[0]);
  },

  findByPlanId(quotePlanId: number): Promise<BenchmarkRow | undefined> {
    return db
      .select()
      .from(quoteBenchmarksTable)
      .where(eq(quoteBenchmarksTable.quotePlanId, quotePlanId))
      .then((rows) => rows[0]);
  },

  findComparable(params: {
    carrier: string;
    planType: string;
    state?: string | null;
    county?: string | null;
    groupSizeBand?: string | null;
    fundingType?: string | null;
    ageBandAvg?: number | null;
    excludePlanId: number;
  }): Promise<BenchmarkRow[]> {
    const conditions = [
      eq(quoteBenchmarksTable.carrier, params.carrier),
      eq(quoteBenchmarksTable.planType, params.planType),
      sql`${quoteBenchmarksTable.quotePlanId} != ${params.excludePlanId}`,
    ];

    if (params.state) {
      conditions.push(eq(quoteBenchmarksTable.state, params.state));
    }
    if (params.groupSizeBand) {
      conditions.push(eq(quoteBenchmarksTable.groupSizeBand, params.groupSizeBand));
    }
    if (params.fundingType) {
      conditions.push(eq(quoteBenchmarksTable.fundingType, params.fundingType));
    }

    return db
      .select()
      .from(quoteBenchmarksTable)
      .where(and(...conditions));
  },

  findComparableForCarrierComparison(params: {
    planType: string;
    state?: string | null;
    groupSizeBand?: string | null;
    fundingType?: string | null;
  }): Promise<BenchmarkRow[]> {
    const conditions = [
      eq(quoteBenchmarksTable.planType, params.planType),
    ];
    if (params.state) conditions.push(eq(quoteBenchmarksTable.state, params.state));
    if (params.groupSizeBand) conditions.push(eq(quoteBenchmarksTable.groupSizeBand, params.groupSizeBand));
    if (params.fundingType) conditions.push(eq(quoteBenchmarksTable.fundingType, params.fundingType));

    return db
      .select()
      .from(quoteBenchmarksTable)
      .where(and(...conditions));
  },

  findAll(): Promise<BenchmarkRow[]> {
    return db.select().from(quoteBenchmarksTable);
  },
};
