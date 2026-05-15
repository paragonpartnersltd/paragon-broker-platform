import { userProfileRepository } from "../repositories/userProfileRepository";
import { db, userProfilesTable, groupsTable, rfpSubmissionsTable, quoteAnalysesTable } from "@workspace/db";
import { eq, and, inArray, gte } from "drizzle-orm";

export type RepBrokerSummary = {
  profile: typeof userProfilesTable.$inferSelect;
  groupCount: number;
  activeRfpCount: number;
  recentAnalysisCount: number;
  upcomingRenewals: UpcomingRenewal[];
  lastSeenAt: Date | null;
};

export type UpcomingRenewal = {
  groupId: number;
  groupName: string;
  renewalDate: string;
  carrier: string;
  daysUntilRenewal: number;
  hasActiveRfp: boolean;
};

export type PipelineMonth = {
  month: string;
  label: string;
  renewals: PipelineRenewal[];
};

export type PipelineRenewal = {
  groupId: number;
  groupName: string;
  brokerName: string | null;
  brokerClerkId: string;
  carrier: string;
  renewalDate: string;
  rfpStatus: string | null;
};

export type ActivityFlag = {
  brokerClerkId: string;
  brokerName: string | null;
  groupId: number;
  groupName: string;
  carrier: string;
  renewalDate: string;
  daysUntilRenewal: number;
};

function parseRenewalDate(dateStr: string | null | undefined): Date | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? null : d;
}

function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export const userProfileService = {
  async upsertOnLogin(clerkUserId: string, name?: string, email?: string) {
    return userProfileRepository.upsert({
      clerkUserId,
      name: name ?? null,
      email: email ?? null,
      lastSeenAt: new Date(),
    });
  },

  async getProfile(clerkUserId: string) {
    return userProfileRepository.findByClerkId(clerkUserId);
  },

  async getAllProfiles() {
    return userProfileRepository.findAll();
  },

  async updateProfile(clerkUserId: string, data: {
    role?: string;
    territory?: string;
    assignedRepId?: string | null;
    name?: string;
    agencyId?: number | null;
    agencyName?: string | null;
    agencyLogoUrl?: string | null;
  }) {
    return userProfileRepository.update(clerkUserId, data);
  },

  async getRepBrokers(repClerkUserId: string): Promise<RepBrokerSummary[]> {
    const brokers = await userProfileRepository.findBrokersByRepId(repClerkUserId);
    if (brokers.length === 0) return [];

    const brokerIds = brokers.map((b) => b.clerkUserId);
    const now = new Date();
    const in90Days = new Date(now.getTime() + 90 * 86_400_000);

    const [groups, rfps, analyses] = await Promise.all([
      db.select().from(groupsTable).where(inArray(groupsTable.brokerUserId, brokerIds)),
      db.select().from(rfpSubmissionsTable).where(
        and(inArray(rfpSubmissionsTable.brokerUserId, brokerIds), inArray(rfpSubmissionsTable.status, ["draft", "in_progress", "submitted"]))
      ),
      db.select().from(quoteAnalysesTable).where(
        and(inArray(quoteAnalysesTable.brokerUserId, brokerIds), gte(quoteAnalysesTable.createdAt, new Date(now.getTime() - 30 * 86_400_000)))
      ),
    ]);

    const rfpByGroup = new Map<number, string>();
    for (const rfp of rfps) {
      rfpByGroup.set(rfp.groupId, rfp.status);
    }

    return brokers.map((broker) => {
      const brokerGroups = groups.filter((g) => g.brokerUserId === broker.clerkUserId);
      const brokerRfps = rfps.filter((r) => r.brokerUserId === broker.clerkUserId);
      const brokerAnalyses = analyses.filter((a) => a.brokerUserId === broker.clerkUserId);

      const upcomingRenewals: UpcomingRenewal[] = brokerGroups
        .filter((g) => {
          const d = parseRenewalDate(g.renewalDate);
          return d && d >= now && d <= in90Days;
        })
        .map((g) => {
          const d = parseRenewalDate(g.renewalDate)!;
          return {
            groupId: g.id,
            groupName: g.name,
            renewalDate: g.renewalDate!,
            carrier: g.carrier,
            daysUntilRenewal: daysBetween(now, d),
            hasActiveRfp: rfpByGroup.has(g.id),
          };
        })
        .sort((a, b) => a.daysUntilRenewal - b.daysUntilRenewal);

      return {
        profile: broker,
        groupCount: brokerGroups.length,
        activeRfpCount: brokerRfps.length,
        recentAnalysisCount: brokerAnalyses.length,
        upcomingRenewals,
        lastSeenAt: broker.lastSeenAt,
      };
    });
  },

  async getRepPipeline(repClerkUserId: string): Promise<PipelineMonth[]> {
    const brokers = await userProfileRepository.findBrokersByRepId(repClerkUserId);
    if (brokers.length === 0) return buildEmptyPipeline();

    const brokerIds = brokers.map((b) => b.clerkUserId);
    const brokerNameMap = new Map(brokers.map((b) => [b.clerkUserId, b.name]));

    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 12, 1);

    const groups = await db.select().from(groupsTable).where(inArray(groupsTable.brokerUserId, brokerIds));
    const rfps = await db.select().from(rfpSubmissionsTable).where(inArray(rfpSubmissionsTable.brokerUserId, brokerIds));

    const rfpByGroup = new Map<number, string>();
    const rfpUpdatedAt = new Map<number, Date>();
    for (const rfp of rfps) {
      const existing = rfpUpdatedAt.get(rfp.groupId);
      if (!existing || rfp.updatedAt > existing) {
        rfpByGroup.set(rfp.groupId, rfp.status);
        rfpUpdatedAt.set(rfp.groupId, rfp.updatedAt);
      }
    }

    const months = buildEmptyPipeline();
    const monthKeys = months.map((m) => m.month);

    for (const group of groups) {
      const d = parseRenewalDate(group.renewalDate);
      if (!d) continue;
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const idx = monthKeys.indexOf(monthKey);
      if (idx === -1) continue;

      months[idx].renewals.push({
        groupId: group.id,
        groupName: group.name,
        brokerName: brokerNameMap.get(group.brokerUserId) ?? null,
        brokerClerkId: group.brokerUserId,
        carrier: group.carrier,
        renewalDate: group.renewalDate!,
        rfpStatus: rfpByGroup.get(group.id) ?? null,
      });
    }

    return months;
  },

  async getActivityFlags(repClerkUserId: string): Promise<ActivityFlag[]> {
    const brokers = await userProfileRepository.findBrokersByRepId(repClerkUserId);
    if (brokers.length === 0) return [];

    const brokerIds = brokers.map((b) => b.clerkUserId);
    const brokerNameMap = new Map(brokers.map((b) => [b.clerkUserId, b.name]));

    const now = new Date();
    const in60Days = new Date(now.getTime() + 60 * 86_400_000);

    const groups = await db.select().from(groupsTable).where(inArray(groupsTable.brokerUserId, brokerIds));
    const rfps = await db.select().from(rfpSubmissionsTable).where(
      and(inArray(rfpSubmissionsTable.brokerUserId, brokerIds), inArray(rfpSubmissionsTable.status, ["draft", "in_progress", "submitted"]))
    );

    const groupsWithActiveRfp = new Set(rfps.map((r) => r.groupId));

    const flags: ActivityFlag[] = [];
    for (const group of groups) {
      const d = parseRenewalDate(group.renewalDate);
      if (!d) continue;
      const days = daysBetween(now, d);
      if (days < 0 || days > 60) continue;
      if (groupsWithActiveRfp.has(group.id)) continue;

      flags.push({
        brokerClerkId: group.brokerUserId,
        brokerName: brokerNameMap.get(group.brokerUserId) ?? null,
        groupId: group.id,
        groupName: group.name,
        carrier: group.carrier,
        renewalDate: group.renewalDate!,
        daysUntilRenewal: days,
      });
    }

    return flags.sort((a, b) => a.daysUntilRenewal - b.daysUntilRenewal);
  },
};

function buildEmptyPipeline(): PipelineMonth[] {
  const now = new Date();
  const months: PipelineMonth[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
    months.push({ month, label, renewals: [] });
  }
  return months;
}
