import { pgTable, serial, text, integer, timestamp, json, boolean } from "drizzle-orm/pg-core";

export const rfpSubmissionsTable = pgTable("rfp_submissions", {
  id: serial("id").primaryKey(),
  brokerUserId: text("broker_user_id").notNull(),
  orgId: text("org_id"),
  brokerName: text("broker_name"),
  brokerageName: text("brokerage_name"),
  groupId: integer("group_id").notNull(),
  groupName: text("group_name").notNull(),
  title: text("title").notNull(),
  coverageTypes: json("coverage_types").$type<string[]>().default([]),
  effectiveDate: text("effective_date"),
  requestedCommission: text("requested_commission"),
  emailSubject: text("email_subject"),
  emailMessage: text("email_message"),
  documentNames: json("document_names").$type<string[]>().default([]),
  status: text("status").notNull().default("draft"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const rfpSubmissionCarriersTable = pgTable("rfp_submission_carriers", {
  id: serial("id").primaryKey(),
  rfpSubmissionId: integer("rfp_submission_id").notNull(),
  carrierName: text("carrier_name").notNull(),
  carrierEmail: text("carrier_email"),
  coverageTypes: json("coverage_types").$type<string[]>().default([]),
  status: text("status").notNull().default("pending"),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  receivedAt: timestamp("received_at", { withTimezone: true }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export type RfpSubmission = typeof rfpSubmissionsTable.$inferSelect;
export type InsertRfpSubmission = typeof rfpSubmissionsTable.$inferInsert;
export type RfpSubmissionCarrier = typeof rfpSubmissionCarriersTable.$inferSelect;
export type InsertRfpSubmissionCarrier = typeof rfpSubmissionCarriersTable.$inferInsert;
