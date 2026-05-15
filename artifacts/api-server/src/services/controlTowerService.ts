import { controlTowerRepository } from "../repositories/controlTowerRepository";

export const controlTowerService = {
  async getSummary(tenantId: string) {
    const [casesByStatus, commissions, exceptions, feedHealth] = await Promise.all([
      controlTowerRepository.getCasesByStatus(tenantId),
      controlTowerRepository.getCommissionSummary(tenantId),
      controlTowerRepository.getExceptions(tenantId, "open"),
      controlTowerRepository.getFeedHealth(tenantId),
    ]);

    const totalLivesCases = await controlTowerRepository.getCases(tenantId);
    const totalLives = totalLivesCases.reduce((sum, c) => sum + (c.totalLives || 0), 0);
    const totalPremium = totalLivesCases
      .filter((c) => c.status === "in_force")
      .reduce((sum, c) => sum + parseFloat(c.annualPremium || "0"), 0);

    const activeCases = totalLivesCases.filter((c) => c.status === "in_force").length;
    const pipelineCases = totalLivesCases.filter((c) =>
      ["rfp", "quoting", "proposal"].includes(c.status)
    );
    const pipelineValue = pipelineCases.reduce(
      (sum, c) => sum + parseFloat(c.annualPremium || "0"),
      0
    );

    const openRfps = totalLivesCases.filter((c) => c.status === "rfp").length;

    const now = new Date();
    const in30 = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const renewals30 = totalLivesCases.filter((c) => {
      if (c.status !== "in_force" || !c.effectiveDate) return false;
      const ed = new Date(c.effectiveDate);
      return ed >= now && ed <= in30;
    }).length;

    return {
      totalPremium,
      totalLives,
      activeCases,
      pipelineValue,
      pipelineCaseCount: pipelineCases.length,
      commissionYTD: parseFloat(commissions?.totalReceived || "0"),
      commissionExpected: parseFloat(commissions?.totalExpected || "0"),
      openExceptions: exceptions.length,
      renewals30,
      openRfps,
      feedHealth: feedHealth.map((f) => ({
        source: f.source,
        lastSyncAt: f.lastSyncAt?.toISOString() || null,
        recordsSynced: f.recordsSynced,
        errorsCount: f.errorsCount,
        healthScore: f.healthScore,
      })),
    };
  },

  async getFunnel(tenantId: string) {
    const casesByStatus = await controlTowerRepository.getCasesByStatus(tenantId);
    const stageOrder = ["rfp", "quoting", "proposal", "sold", "in_force"];
    return stageOrder.map((stage) => {
      const found = casesByStatus.find((r) => r.status === stage);
      return {
        stage,
        count: found?.count || 0,
        premium: parseFloat(found?.totalPremium || "0"),
      };
    });
  },

  async getCarrierLeaderboard(tenantId: string) {
    const rows = await controlTowerRepository.getCarrierLeaderboard(tenantId);
    return rows.map((r) => {
      const inForce = parseFloat(r.totalPremium);
      const written = parseFloat(r.writtenPremium);
      const pctChange = written > 0 ? ((inForce - written) / written) * 100 : 0;
      return {
        carrier: r.carrier,
        casesWon: r.casesWon,
        totalPremium: inForce,
        writtenPremium: written,
        pctChange: Math.round(pctChange * 10) / 10,
      };
    });
  },

  async getExceptions(tenantId: string) {
    const rows = await controlTowerRepository.getExceptions(tenantId);
    return rows.map((r) => ({
      id: r.id,
      caseId: r.caseId,
      policyId: r.policyId,
      exceptionType: r.exceptionType,
      severity: r.severity,
      description: r.description,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      resolvedAt: r.resolvedAt?.toISOString() || null,
    }));
  },

  async getRenewals(tenantId: string) {
    const rows = await controlTowerRepository.getUpcomingRenewals(tenantId);
    return rows.map((r) => ({
      id: r.id,
      employerName: r.employerName,
      effectiveDate: r.effectiveDate,
      annualPremium: parseFloat(r.annualPremium || "0"),
      totalLives: r.totalLives,
      assignedRep: r.assignedRep,
      status: r.status,
      linesOfBusiness: r.linesOfBusiness,
      segment: r.segment,
    }));
  },

  async getAllRenewals(tenantId: string, daysAhead?: number) {
    const rows = await controlTowerRepository.getAllRenewals(tenantId, daysAhead);
    return rows.map((r) => ({
      id: r.id,
      employerName: r.employerName,
      effectiveDate: r.effectiveDate,
      annualPremium: parseFloat(r.annualPremium || "0"),
      totalLives: r.totalLives,
      assignedRep: r.assignedRep,
      status: r.status,
      linesOfBusiness: r.linesOfBusiness,
      segment: r.segment,
    }));
  },

  async getFeedHealth(tenantId: string) {
    const rows = await controlTowerRepository.getFeedHealth(tenantId);
    return rows.map((f) => ({
      id: f.id,
      source: f.source,
      lastSyncAt: f.lastSyncAt?.toISOString() || null,
      recordsSynced: f.recordsSynced,
      errorsCount: f.errorsCount,
      healthScore: f.healthScore,
    }));
  },
};
