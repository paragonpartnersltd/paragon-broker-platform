import { db } from "@workspace/db";
import {
  ctCasesTable,
  ctPoliciesTable,
  ctCommissionTrackingTable,
  ctExceptionsTable,
  ctFeedHealthTable,
} from "@workspace/db";
import { eq, and, sql, desc, asc } from "drizzle-orm";

export const controlTowerRepository = {
  async getCases(tenantId: string) {
    return db.select().from(ctCasesTable).where(eq(ctCasesTable.brokerUserId, tenantId));
  },

  async getCasesByStatus(tenantId: string) {
    return db
      .select({
        status: ctCasesTable.status,
        count: sql<number>`count(*)::int`,
        totalPremium: sql<string>`coalesce(sum(${ctCasesTable.annualPremium}), 0)`,
      })
      .from(ctCasesTable)
      .where(eq(ctCasesTable.brokerUserId, tenantId))
      .groupBy(ctCasesTable.status);
  },

  async getPolicies(tenantId: string) {
    return db.select().from(ctPoliciesTable).where(eq(ctPoliciesTable.brokerUserId, tenantId));
  },

  async getCarrierLeaderboard(tenantId: string) {
    return db
      .select({
        carrier: ctPoliciesTable.carrier,
        totalPremium: sql<string>`coalesce(sum(${ctPoliciesTable.inForcePremium}), 0)`,
        writtenPremium: sql<string>`coalesce(sum(${ctPoliciesTable.writtenPremium}), 0)`,
        casesWon: sql<number>`count(distinct ${ctPoliciesTable.caseId})::int`,
      })
      .from(ctPoliciesTable)
      .where(and(eq(ctPoliciesTable.brokerUserId, tenantId), eq(ctPoliciesTable.status, "active")))
      .groupBy(ctPoliciesTable.carrier)
      .orderBy(sql`sum(${ctPoliciesTable.inForcePremium}) desc`);
  },

  async getCommissionSummary(tenantId: string) {
    const rows = await db
      .select({
        totalExpected: sql<string>`coalesce(sum(${ctCommissionTrackingTable.expectedAmount}), 0)`,
        totalReceived: sql<string>`coalesce(sum(${ctCommissionTrackingTable.receivedAmount}), 0)`,
        totalVariance: sql<string>`coalesce(sum(${ctCommissionTrackingTable.variance}), 0)`,
      })
      .from(ctCommissionTrackingTable)
      .where(eq(ctCommissionTrackingTable.brokerUserId, tenantId));
    return rows[0];
  },

  async getExceptions(tenantId: string, statusFilter?: string) {
    const conditions = [eq(ctExceptionsTable.brokerUserId, tenantId)];
    if (statusFilter) {
      conditions.push(eq(ctExceptionsTable.status, statusFilter));
    }
    return db
      .select()
      .from(ctExceptionsTable)
      .where(and(...conditions))
      .orderBy(
        sql`CASE ${ctExceptionsTable.severity} WHEN 'critical' THEN 1 WHEN 'warning' THEN 2 ELSE 3 END`,
        desc(ctExceptionsTable.createdAt)
      );
  },

  async getFeedHealth(tenantId: string) {
    return db
      .select()
      .from(ctFeedHealthTable)
      .where(eq(ctFeedHealthTable.brokerUserId, tenantId))
      .orderBy(asc(ctFeedHealthTable.source));
  },

  async getUpcomingRenewals(tenantId: string, daysAhead = 30) {
    return db
      .select()
      .from(ctCasesTable)
      .where(
        and(
          eq(ctCasesTable.brokerUserId, tenantId),
          eq(ctCasesTable.status, "in_force"),
          sql`${ctCasesTable.effectiveDate} IS NOT NULL`
        )
      )
      .orderBy(asc(ctCasesTable.effectiveDate));
  },

  async getAllRenewals(tenantId: string, daysAhead?: number) {
    const conditions = [eq(ctCasesTable.brokerUserId, tenantId)];
    if (daysAhead !== undefined) {
      conditions.push(eq(ctCasesTable.status, "in_force"));
      conditions.push(sql`${ctCasesTable.effectiveDate} IS NOT NULL`);
    }
    return db
      .select()
      .from(ctCasesTable)
      .where(and(...conditions))
      .orderBy(asc(ctCasesTable.effectiveDate));
  },
};
