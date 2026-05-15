import { db, timeSessionsTable, timeEntriesTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const PAGE_SAVINGS: Record<string, { label: string; manualMins: number; appMins: number }> = {
  "/quotes":         { label: "Plan Analysis",       manualMins: 180, appMins: 25 },
  "/audit":          { label: "Membership Audit",    manualMins: 240, appMins: 45 },
  "/rfp":            { label: "RFP Management",      manualMins: 120, appMins: 15 },
  "/benefit-guides": { label: "Benefit Guides",      manualMins: 180, appMins: 20 },
  "/renewals":       { label: "Renewals Review",     manualMins: 60,  appMins: 8  },
  "/commissions":    { label: "Commission Tracking", manualMins: 120, appMins: 10 },
  "/groups":         { label: "Client Management",   manualMins: 30,  appMins: 5  },
  "/dashboard":      { label: "Dashboard",           manualMins: 0,   appMins: 0  },
};

function savingsRate(page: string): number {
  const p = PAGE_SAVINGS[page];
  if (!p || p.appMins === 0) return 0;
  return (p.manualMins - p.appMins) / p.appMins;
}

function computeSavingsSeconds(pageSeconds: Record<string, number>): number {
  return Object.entries(pageSeconds).reduce((acc, [page, secs]) => {
    return acc + secs * savingsRate(page);
  }, 0);
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function ytdStartStr(): string {
  return `${new Date().getFullYear()}-01-01`;
}

function monthStartStr(): string {
  const n = new Date();
  const m = String(n.getMonth() + 1).padStart(2, "0");
  return `${n.getFullYear()}-${m}-01`;
}

export const timeService = {
  async heartbeat(userId: string, orgId: string | null, page: string, secondsActive: number) {
    const date = todayStr();
    const cleanPage = page.split("?")[0];
    const existing = await db
      .select()
      .from(timeSessionsTable)
      .where(and(eq(timeSessionsTable.userId, userId), eq(timeSessionsTable.date, date)))
      .limit(1);

    if (existing.length > 0) {
      const row = existing[0];
      const pageSeconds: Record<string, number> = { ...(row.pageSeconds as Record<string, number>) };
      pageSeconds[cleanPage] = (pageSeconds[cleanPage] ?? 0) + secondsActive;
      await db
        .update(timeSessionsTable)
        .set({
          totalSeconds: row.totalSeconds + secondsActive,
          pageSeconds,
          lastActiveAt: new Date(),
        })
        .where(eq(timeSessionsTable.id, row.id));
    } else {
      const pageSeconds: Record<string, number> = { [cleanPage]: secondsActive };
      await db.insert(timeSessionsTable).values({
        userId,
        orgId,
        date,
        totalSeconds: secondsActive,
        pageSeconds,
        lastActiveAt: new Date(),
      });
    }
  },

  async getSummary(userId: string, orgId: string | null, role: string) {
    const sessions = await db
      .select()
      .from(timeSessionsTable)
      .where(eq(timeSessionsTable.userId, userId))
      .orderBy(desc(timeSessionsTable.date));

    const ytdStart = ytdStartStr();
    const monthStart = monthStartStr();

    let allTimeSeconds = 0;
    let ytdSeconds = 0;
    let thisMonthSeconds = 0;
    let allTimeSavingsSeconds = 0;
    const byPage: Record<string, number> = {};
    const byMonth: Record<string, number> = {};

    for (const s of sessions) {
      allTimeSeconds += s.totalSeconds;
      const ps = (s.pageSeconds as Record<string, number>) ?? {};
      const savings = computeSavingsSeconds(ps);
      allTimeSavingsSeconds += savings;

      const month = s.date.slice(0, 7);
      byMonth[month] = (byMonth[month] ?? 0) + s.totalSeconds;

      for (const [page, secs] of Object.entries(ps)) {
        byPage[page] = (byPage[page] ?? 0) + secs;
      }

      if (s.date >= ytdStart) ytdSeconds += s.totalSeconds;
      if (s.date >= monthStart) thisMonthSeconds += s.totalSeconds;
    }

    const featureBreakdown = Object.entries(byPage).map(([page, secs]) => ({
      page,
      label: PAGE_SAVINGS[page]?.label ?? page,
      seconds: secs,
    })).sort((a, b) => b.seconds - a.seconds);

    const monthlyTrend = Object.entries(byMonth)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([month, secs]) => ({ month, seconds: secs }));

    let supportMinutes = 0;
    if (role === "admin" || role === "rep") {
      const entries = await db
        .select()
        .from(timeEntriesTable)
        .where(eq(timeEntriesTable.loggedByUserId, userId));
      supportMinutes = entries.reduce((s, e) => s + e.durationMinutes, 0);
    }

    return {
      allTimeSeconds,
      ytdSeconds,
      thisMonthSeconds,
      allTimeSavingsSeconds,
      supportMinutes,
      featureBreakdown,
      monthlyTrend,
    };
  },

  async getAdminReport(orgId: string | null) {
    const sessions = orgId
      ? await db.select().from(timeSessionsTable).where(eq(timeSessionsTable.orgId, orgId)).orderBy(desc(timeSessionsTable.date))
      : await db.select().from(timeSessionsTable).orderBy(desc(timeSessionsTable.date));
    const byUser: Record<string, { totalSeconds: number; lastActiveAt: Date }> = {};
    for (const s of sessions) {
      if (!byUser[s.userId]) byUser[s.userId] = { totalSeconds: 0, lastActiveAt: s.lastActiveAt };
      byUser[s.userId].totalSeconds += s.totalSeconds;
      if (s.lastActiveAt > byUser[s.userId].lastActiveAt) byUser[s.userId].lastActiveAt = s.lastActiveAt;
    }
    return Object.entries(byUser).map(([userId, data]) => ({ userId, ...data }));
  },

  async listEntries(orgId: string | null) {
    return db.select().from(timeEntriesTable).orderBy(desc(timeEntriesTable.createdAt));
  },

  async createEntry(data: {
    loggedByUserId: string;
    groupId?: number;
    groupName?: string;
    date: string;
    durationMinutes: number;
    category: string;
    description?: string;
    orgId?: string | null;
  }) {
    const [row] = await db.insert(timeEntriesTable).values(data).returning();
    return row;
  },

  async deleteEntry(id: number, userId: string) {
    await db.delete(timeEntriesTable).where(and(eq(timeEntriesTable.id, id), eq(timeEntriesTable.loggedByUserId, userId)));
  },
};
