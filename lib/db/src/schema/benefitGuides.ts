import { pgTable, serial, text, integer, json, timestamp } from "drizzle-orm/pg-core";

export type SelectedPlanRef = {
  quoteAnalysisId: number;
  coverageType: string;
  planNumber: number;
  role: string;
  planLabel?: string;
};

export type GuideSections = {
  termsAndDefinitions: boolean;
  importantItems: boolean;
  legalNotices: boolean;
  contactPage: boolean;
  notesPage: boolean;
};

export type CarrierContact = {
  carrierName: string;
  phone: string;
  groupNumber: string;
  website: string;
  memberServices: string;
  sameAsPrevious: boolean;
};

export type CarrierContacts = Record<string, CarrierContact>;

export type GuideDocument = {
  id: string;
  category: "benefit_summary" | "rates" | "other";
  fileName: string;
  dataUrl: string;
  addedAt: string;
};

export const benefitGuidesTable = pgTable("benefit_guides", {
  id: serial("id").primaryKey(),
  quoteAnalysisId: integer("quote_analysis_id"),
  groupId: integer("group_id"),
  title: text("title").notNull(),
  planYear: text("plan_year"),
  employerName: text("employer_name"),
  effectiveDate: text("effective_date"),
  companyLogoDataUrl: text("company_logo_data_url"),
  brokerName: text("broker_name"),
  brokerEmail: text("broker_email"),
  brokerPhone: text("broker_phone"),
  brokerageName: text("brokerage_name"),
  waitingPeriod: text("waiting_period").default("The day after 30 days of continuous full-time employment."),
  terminationRule: text("termination_rule").default("At the end of the month in which employment is terminated."),
  eligibleHours: text("eligible_hours").default("Full-time employees working an average of 30 hours per week."),
  openEnrollmentInfo: text("open_enrollment_info").default("30 days prior to the plan renewal date. Changes take effect on the renewal date."),
  selectedPlans: json("selected_plans").$type<SelectedPlanRef[]>().default([]),
  carrierContacts: json("carrier_contacts").$type<CarrierContacts>().default({}),
  includeSections: json("include_sections").$type<GuideSections>().default({
    termsAndDefinitions: true,
    importantItems: true,
    legalNotices: true,
    contactPage: true,
    notesPage: true,
  }),
  documents: json("documents").$type<GuideDocument[]>().default([]),
  status: text("status").notNull().default("draft"),
  brokerUserId: text("broker_user_id").notNull(),
  orgId: text("org_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});
