import { db } from "@workspace/db";
import {
  ctCasesTable,
  ctPoliciesTable,
  ctCommissionTrackingTable,
  ctExceptionsTable,
  ctFeedHealthTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";

export async function seedControlTowerData(userId: string) {
  await db.delete(ctFeedHealthTable).where(eq(ctFeedHealthTable.brokerUserId, userId));
  await db.delete(ctExceptionsTable).where(eq(ctExceptionsTable.brokerUserId, userId));
  await db.delete(ctCommissionTrackingTable).where(eq(ctCommissionTrackingTable.brokerUserId, userId));
  await db.delete(ctPoliciesTable).where(eq(ctPoliciesTable.brokerUserId, userId));
  await db.delete(ctCasesTable).where(eq(ctCasesTable.brokerUserId, userId));

  const cases = [
    { employerName: "Acme Corp", segment: "large_group", effectiveDate: "2026-04-28", linesOfBusiness: "medical,dental,vision,life", status: "in_force", assignedRep: "Sarah Mitchell", totalLives: 420, annualPremium: "2100000.00" },
    { employerName: "TechStart Inc", segment: "mid_market", effectiveDate: "2026-05-03", linesOfBusiness: "medical,dental", status: "in_force", assignedRep: "James Chen", totalLives: 185, annualPremium: "890000.00" },
    { employerName: "DataFlow LLC", segment: "large_group", effectiveDate: "2026-05-12", linesOfBusiness: "medical,dental,vision,life,ltd", status: "in_force", assignedRep: "Sarah Mitchell", totalLives: 310, annualPremium: "1400000.00" },
    { employerName: "RetailMax", segment: "mid_market", effectiveDate: "2026-05-18", linesOfBusiness: "medical,dental,vision", status: "in_force", assignedRep: "Mike Torres", totalLives: 145, annualPremium: "650000.00" },
    { employerName: "Pacific Industries", segment: "jumbo", effectiveDate: "2025-09-01", linesOfBusiness: "medical,dental,vision,life,std,ltd", status: "in_force", assignedRep: "Sarah Mitchell", totalLives: 1200, annualPremium: "8500000.00" },
    { employerName: "Summit Healthcare", segment: "large_group", effectiveDate: "2025-07-01", linesOfBusiness: "medical,dental,life", status: "in_force", assignedRep: "James Chen", totalLives: 580, annualPremium: "3200000.00" },
    { employerName: "Meridian Financial", segment: "large_group", effectiveDate: "2025-11-01", linesOfBusiness: "medical,dental,vision,life,ltd", status: "in_force", assignedRep: "Mike Torres", totalLives: 390, annualPremium: "2400000.00" },
    { employerName: "Coastal Logistics", segment: "mid_market", effectiveDate: "2025-06-01", linesOfBusiness: "medical,dental", status: "in_force", assignedRep: "Sarah Mitchell", totalLives: 210, annualPremium: "980000.00" },
    { employerName: "NovaTech Solutions", segment: "large_group", effectiveDate: "2025-08-01", linesOfBusiness: "medical,dental,vision,life", status: "in_force", assignedRep: "James Chen", totalLives: 450, annualPremium: "2800000.00" },
    { employerName: "Greenfield Manufacturing", segment: "jumbo", effectiveDate: "2025-10-01", linesOfBusiness: "medical,dental,vision,life,std,ltd", status: "in_force", assignedRep: "Mike Torres", totalLives: 980, annualPremium: "6200000.00" },
    { employerName: "Atlas Engineering", segment: "large_group", effectiveDate: "2025-04-01", linesOfBusiness: "medical,dental,vision", status: "in_force", assignedRep: "Sarah Mitchell", totalLives: 320, annualPremium: "1850000.00" },
    { employerName: "Pinnacle Services", segment: "mid_market", effectiveDate: "2025-12-01", linesOfBusiness: "medical,dental", status: "in_force", assignedRep: "James Chen", totalLives: 165, annualPremium: "720000.00" },
    { employerName: "Vertex Partners", segment: "large_group", effectiveDate: "2025-05-01", linesOfBusiness: "medical,dental,vision,life", status: "in_force", assignedRep: "Mike Torres", totalLives: 475, annualPremium: "2950000.00" },
    { employerName: "Canyon Resources", segment: "mid_market", effectiveDate: "2025-03-01", linesOfBusiness: "medical,dental,life", status: "in_force", assignedRep: "Sarah Mitchell", totalLives: 190, annualPremium: "850000.00" },
    { employerName: "Horizon Media", segment: "large_group", effectiveDate: "2025-02-01", linesOfBusiness: "medical,dental,vision,life,std", status: "in_force", assignedRep: "James Chen", totalLives: 540, annualPremium: "3100000.00" },
    { employerName: "Sterling Corp", segment: "mid_market", effectiveDate: null, linesOfBusiness: "medical,dental,vision", status: "rfp", assignedRep: "Sarah Mitchell", totalLives: 280, annualPremium: "1500000.00" },
    { employerName: "Brightside Labs", segment: "large_group", effectiveDate: null, linesOfBusiness: "medical,dental,vision,life", status: "rfp", assignedRep: "James Chen", totalLives: 350, annualPremium: "2100000.00" },
    { employerName: "Oakhurst Foods", segment: "mid_market", effectiveDate: null, linesOfBusiness: "medical,dental", status: "quoting", assignedRep: "Mike Torres", totalLives: 220, annualPremium: "1100000.00" },
    { employerName: "Clearview Analytics", segment: "large_group", effectiveDate: null, linesOfBusiness: "medical,dental,vision,life,ltd", status: "quoting", assignedRep: "Sarah Mitchell", totalLives: 410, annualPremium: "2600000.00" },
    { employerName: "Redstone Capital", segment: "mid_market", effectiveDate: null, linesOfBusiness: "medical,dental", status: "proposal", assignedRep: "James Chen", totalLives: 175, annualPremium: "900000.00" },
    { employerName: "Ironclad Security", segment: "large_group", effectiveDate: null, linesOfBusiness: "medical,dental,vision", status: "proposal", assignedRep: "Mike Torres", totalLives: 290, annualPremium: "1650000.00" },
    { employerName: "Northwind Energy", segment: "jumbo", effectiveDate: null, linesOfBusiness: "medical,dental,vision,life,std,ltd", status: "rfp", assignedRep: "Sarah Mitchell", totalLives: 850, annualPremium: "5800000.00" },
    { employerName: "Silverlake Ventures", segment: "mid_market", effectiveDate: null, linesOfBusiness: "medical,dental", status: "quoting", assignedRep: "James Chen", totalLives: 155, annualPremium: "780000.00" },
    { employerName: "Granite Construction", segment: "large_group", effectiveDate: null, linesOfBusiness: "medical,dental,vision,life", status: "sold", assignedRep: "Mike Torres", totalLives: 380, annualPremium: "2300000.00" },
    { employerName: "Cascade Pharma", segment: "large_group", effectiveDate: null, linesOfBusiness: "medical,dental,vision,life,ltd", status: "sold", assignedRep: "Sarah Mitchell", totalLives: 520, annualPremium: "3400000.00" },
  ];

  const insertedCases = await db.insert(ctCasesTable).values(
    cases.map((c) => ({ ...c, brokerUserId: userId }))
  ).returning();

  const carriers = ["BlueCross", "Aetna", "Cigna", "UHC", "Guardian", "MetLife", "Lincoln Financial"];
  const lobs = ["medical", "dental", "vision", "life", "std", "ltd"];

  const policyRows: any[] = [];
  for (const cas of insertedCases.filter((c) => c.status === "in_force")) {
    const casLobs = (cas.linesOfBusiness || "medical").split(",");
    const primaryCarrier = carriers[Math.floor(Math.random() * 4)];
    for (const lob of casLobs) {
      const premium = parseFloat(cas.annualPremium || "0") / casLobs.length;
      policyRows.push({
        caseId: cas.id,
        carrier: lob === "life" || lob === "std" || lob === "ltd" ? carriers[4 + Math.floor(Math.random() * 3)] : primaryCarrier,
        lob: lob.trim(),
        planName: `${lob.charAt(0).toUpperCase() + lob.slice(1)} Plan`,
        policyNumber: `POL-${cas.id}-${lob.substring(0, 3).toUpperCase()}`,
        writtenPremium: premium.toFixed(2),
        inForcePremium: (premium * (0.98 + Math.random() * 0.06)).toFixed(2),
        effectiveDate: cas.effectiveDate,
        status: "active",
        brokerUserId: userId,
      });
    }
  }
  const insertedPolicies = await db.insert(ctPoliciesTable).values(policyRows).returning();

  const commissionRows: any[] = [];
  const months = ["2026-01", "2026-02", "2026-03", "2026-04"];
  for (const policy of insertedPolicies.slice(0, 30)) {
    for (const month of months) {
      const expected = parseFloat(policy.inForcePremium || "0") * 0.04 / 12;
      const received = month === "2026-04" ? null : (expected * (0.95 + Math.random() * 0.10));
      const variance = received !== null ? received - expected : null;
      commissionRows.push({
        policyId: policy.id,
        caseId: policy.caseId,
        carrier: policy.carrier,
        lob: policy.lob,
        period: month,
        expectedAmount: expected.toFixed(2),
        receivedAmount: received !== null ? received.toFixed(2) : null,
        variance: variance !== null ? variance.toFixed(2) : null,
        status: received !== null ? (Math.abs(variance!) < 5 ? "reconciled" : "exception") : "expected",
        brokerUserId: userId,
      });
    }
  }
  await db.insert(ctCommissionTrackingTable).values(commissionRows);

  const exceptionRows = [
    { caseId: insertedCases[0]?.id, exceptionType: "missing_commission", severity: "critical", description: "Missing Q4 commission statement — Aetna / Acme Corp ($8,400 expected)", status: "open" },
    { caseId: insertedCases[3]?.id, exceptionType: "premium_mismatch", severity: "warning", description: "Premium mismatch $420/mo — BlueCross / RetailMax (billed $4,120 vs expected $3,700)", status: "open" },
    { exceptionType: "stale_feed", severity: "warning", description: "Stale feed: Carrier Connect AI has not synced in 3 days (last: Apr 9)", status: "open" },
    { caseId: insertedCases[2]?.id, exceptionType: "enrollment_gap", severity: "info", description: "Enrollment gap: 2 members dropped from dental — Cigna / DataFlow LLC", status: "open" },
    { caseId: insertedCases[6]?.id, exceptionType: "unmatched_policy", severity: "critical", description: "Unmatched policy — Guardian / Meridian Financial (policy POL-7892 not in Plansight)", status: "open" },
    { caseId: insertedCases[4]?.id, exceptionType: "rate_mismatch", severity: "warning", description: "Rate mismatch — MetLife LTD / Pacific Industries ($0.38 vs $0.42 per $100)", status: "open" },
    { caseId: insertedCases[8]?.id, exceptionType: "missing_commission", severity: "critical", description: "Missing Feb commission — Cigna / NovaTech Solutions ($5,200 expected)", status: "open" },
  ];
  await db.insert(ctExceptionsTable).values(
    exceptionRows.map((e) => ({ ...e, brokerUserId: userId }))
  );

  const now = new Date();
  const feedRows = [
    { source: "ThreeFlow", lastSyncAt: new Date(now.getTime() - 2 * 60 * 1000), recordsSynced: 1247, errorsCount: 0, healthScore: 100 },
    { source: "Plansight", lastSyncAt: new Date(now.getTime() - 15 * 60 * 1000), recordsSynced: 892, errorsCount: 2, healthScore: 95 },
    { source: "Carrier Connect AI", lastSyncAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000), recordsSynced: 634, errorsCount: 18, healthScore: 45 },
  ];
  await db.insert(ctFeedHealthTable).values(
    feedRows.map((f) => ({ ...f, brokerUserId: userId }))
  );

  return { casesCreated: insertedCases.length, policiesCreated: insertedPolicies.length };
}
