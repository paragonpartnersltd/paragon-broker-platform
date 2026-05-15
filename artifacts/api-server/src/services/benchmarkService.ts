import { benchmarkRepository } from "../repositories/benchmarkRepository";
import { db, groupsTable, quoteAnalysesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "../lib/logger";

type TierData = Record<string, { count: number; currentRate: number | null; renewalRate: number | null; proposedRate: number | null }>;

function computeGroupSizeBand(size: number | null | undefined): string | null {
  if (!size) return null;
  if (size <= 10) return "2_10";
  if (size <= 25) return "11_25";
  if (size <= 50) return "26_50";
  if (size <= 100) return "51_100";
  if (size <= 250) return "101_250";
  return "250_plus";
}

function extractTierRate(tiers: TierData | null | undefined, tierKey: string): string | null {
  if (!tiers) return null;
  const normalizedKeys: Record<string, string[]> = {
    ee: ["employee", "ee", "single", "employee only", "ee only"],
    esp: ["employee + spouse", "ee+sp", "ee + spouse", "employee/spouse", "ee+spouse"],
    ech: ["employee + child", "ee+ch", "ee + child", "ee+child(ren)", "employee/child", "ee+children"],
    fam: ["family", "fam", "employee + family", "ee+family", "ee + family"],
  };
  const keys = normalizedKeys[tierKey] ?? [tierKey];
  for (const k of keys) {
    const match = Object.entries(tiers).find(([key]) => key.toLowerCase() === k.toLowerCase());
    if (match) {
      const rate = match[1].proposedRate ?? match[1].renewalRate ?? match[1].currentRate;
      return rate != null ? String(rate) : null;
    }
  }
  return null;
}

function computeMonthlyPremium(tiers: TierData | null | undefined): string | null {
  if (!tiers) return null;
  let total = 0;
  for (const [, tier] of Object.entries(tiers)) {
    const rate = tier.proposedRate ?? tier.renewalRate ?? tier.currentRate;
    if (rate != null && tier.count > 0) {
      total += tier.count * rate;
    }
  }
  return total > 0 ? total.toFixed(2) : null;
}

function computeRateIncrease(tiers: TierData | null | undefined): string | null {
  if (!tiers) return null;
  let currentTotal = 0;
  let renewalTotal = 0;
  let hasBoth = false;
  for (const [, tier] of Object.entries(tiers)) {
    if (tier.currentRate != null && tier.renewalRate != null && tier.count > 0) {
      currentTotal += tier.count * tier.currentRate;
      renewalTotal += tier.count * tier.renewalRate;
      hasBoth = true;
    }
  }
  if (!hasBoth || currentTotal === 0) return null;
  return (((renewalTotal - currentTotal) / currentTotal) * 100).toFixed(2);
}

function inferFundingType(planData: Record<string, unknown> | null | undefined, memberCount: number | null | undefined): string | null {
  if (planData) {
    const fd = planData as Record<string, any>;
    const funding = fd.fundingType ?? fd.funding_type ?? fd.Funding;
    if (funding) {
      const f = String(funding).toLowerCase();
      if (f.includes("self")) return "self_funded";
      if (f.includes("level")) return "level_funded";
      if (f.includes("fully")) return "fully_insured";
    }
  }
  if (memberCount && memberCount >= 100) return "self_funded";
  return "fully_insured";
}

export type BenchmarkResult = {
  planId: number;
  carrier: string;
  planType: string;
  percentileRank: number | null;
  medianRate: number | null;
  sampleSize: number;
  state: string | null;
  fundingType: string | null;
  groupSizeBand: string | null;
  carrierComparison: string | null;
  caveat: string | null;
  thinPool: boolean;
  submittedRate: number | null;
};

export const benchmarkService = {
  async recordBenchmark(plan: {
    id: number;
    quoteAnalysisId: number;
    carrier: string;
    coverageType: string;
    planType: string | null;
    planData: Record<string, unknown>;
    tiers: TierData;
    brokerUserId: string;
    role: string;
  }) {
    try {
      const analysis = await db
        .select()
        .from(quoteAnalysesTable)
        .where(eq(quoteAnalysesTable.id, plan.quoteAnalysisId))
        .then((rows) => rows[0]);
      if (!analysis) return;

      const group = await db
        .select()
        .from(groupsTable)
        .where(eq(groupsTable.id, analysis.groupId))
        .then((rows) => rows[0]);

      const memberCount = group?.memberCount ?? null;
      const groupSizeBand = computeGroupSizeBand(memberCount);
      const fundingType = inferFundingType(plan.planData, memberCount);

      await benchmarkRepository.upsertByPlan({
        effectiveDate: analysis.effectiveDate ?? null,
        carrier: plan.carrier,
        planType: plan.coverageType,
        planName: plan.planType ?? null,
        fundingType,
        groupSize: memberCount,
        groupSizeBand,
        industry: group?.industry ?? null,
        state: group?.state ?? null,
        county: group?.county ?? null,
        ageBandAvg: null,
        tierEeRate: extractTierRate(plan.tiers, "ee"),
        tierEspRate: extractTierRate(plan.tiers, "esp"),
        tierEchRate: extractTierRate(plan.tiers, "ech"),
        tierFamRate: extractTierRate(plan.tiers, "fam"),
        monthlyTotalPremium: computeMonthlyPremium(plan.tiers),
        rateIncreasePct: plan.role === "current" ? computeRateIncrease(plan.tiers) : null,
        brokerId: plan.brokerUserId,
        groupId: analysis.groupId,
        quotePlanId: plan.id,
        quoteAnalysisId: plan.quoteAnalysisId,
      });
    } catch (err) {
      logger.error({ err, planId: plan.id }, "Failed to record benchmark");
    }
  },

  async getBenchmarksForAnalysis(analysisId: number): Promise<BenchmarkResult[]> {
    const analysis = await db
      .select()
      .from(quoteAnalysesTable)
      .where(eq(quoteAnalysesTable.id, analysisId))
      .then((rows) => rows[0]);
    if (!analysis) return [];

    const group = await db
      .select()
      .from(groupsTable)
      .where(eq(groupsTable.id, analysis.groupId))
      .then((rows) => rows[0]);

    const memberCount = group?.memberCount ?? null;
    const groupSizeBand = computeGroupSizeBand(memberCount);
    const fundingType = inferFundingType(null, memberCount);
    const isLargeGroup = memberCount != null && memberCount >= 100;

    const { quoteBenchmarksTable } = await import("@workspace/db");
    const allBenchmarks = await db
      .select()
      .from(quoteBenchmarksTable)
      .where(eq(quoteBenchmarksTable.quoteAnalysisId, analysisId));

    if (allBenchmarks.length === 0) return [];

    const results: BenchmarkResult[] = [];

    for (const bm of allBenchmarks) {
      const comparable = await benchmarkRepository.findComparable({
        carrier: bm.carrier,
        planType: bm.planType,
        state: group?.state,
        groupSizeBand,
        fundingType: bm.fundingType,
        ageBandAvg: bm.ageBandAvg ? Number(bm.ageBandAvg) : null,
        excludePlanId: bm.quotePlanId,
      });

      const eeRate = bm.tierEeRate ? Number(bm.tierEeRate) : null;
      const compRates = comparable
        .map((c) => (c.tierEeRate ? Number(c.tierEeRate) : null))
        .filter((r): r is number => r != null && r > 0);

      let percentileRank: number | null = null;
      let medianRate: number | null = null;
      const sampleSize = compRates.length;
      const thinPool = sampleSize < 5;

      if (eeRate != null && compRates.length > 0) {
        compRates.sort((a, b) => a - b);
        const belowCount = compRates.filter((r) => r < eeRate).length;
        percentileRank = Math.round((belowCount / compRates.length) * 100);
        medianRate = compRates[Math.floor(compRates.length / 2)];
      }

      let carrierComparison: string | null = null;
      if (sampleSize >= 5 && group?.state) {
        const allCarrierData = await benchmarkRepository.findComparableForCarrierComparison({
          planType: bm.planType,
          state: group.state,
          groupSizeBand,
          fundingType: bm.fundingType,
        });

        const carrierRates = new Map<string, number[]>();
        for (const entry of allCarrierData) {
          const rate = entry.tierEeRate ? Number(entry.tierEeRate) : null;
          if (rate == null || rate <= 0) continue;
          if (!carrierRates.has(entry.carrier)) carrierRates.set(entry.carrier, []);
          carrierRates.get(entry.carrier)!.push(rate);
        }

        if (carrierRates.size >= 2) {
          const carrierMedians = Array.from(carrierRates.entries())
            .filter(([, rates]) => rates.length >= 3)
            .map(([carrier, rates]) => {
              rates.sort((a, b) => a - b);
              return { carrier, median: rates[Math.floor(rates.length / 2)], count: rates.length };
            })
            .sort((a, b) => a.median - b.median);

          if (carrierMedians.length >= 2) {
            const current = carrierMedians.find((c) => c.carrier === bm.carrier);
            const lowest = carrierMedians[0];
            if (current && lowest && lowest.carrier !== bm.carrier) {
              carrierComparison = `${lowest.carrier} has trended lower than ${bm.carrier} for this profile (median EE rate $${lowest.median.toFixed(2)} vs $${current.median.toFixed(2)} across ${lowest.count} comparable quotes)`;
            }
          }
        }
      }

      let caveat: string | null = null;
      if (isLargeGroup) {
        caveat = "Large group rates are experience-rated — use as directional reference only";
      }

      results.push({
        planId: bm.quotePlanId,
        carrier: bm.carrier,
        planType: bm.planType,
        percentileRank,
        medianRate,
        sampleSize,
        state: bm.state,
        fundingType: bm.fundingType,
        groupSizeBand: bm.groupSizeBand,
        carrierComparison,
        caveat,
        thinPool,
        submittedRate: eeRate,
      });
    }

    return results;
  },

  async getFullPool() {
    return benchmarkRepository.findAll();
  },
};
