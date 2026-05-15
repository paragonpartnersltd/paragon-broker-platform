import { pgTable, serial, text, integer, timestamp, json } from "drizzle-orm/pg-core";

export const rfpEmailAuditLogTable = pgTable("rfp_email_audit_log", {
  id: serial("id").primaryKey(),
  rfpId: integer("rfp_id").notNull(),
  tenantId: text("tenant_id").notNull(),
  userId: text("user_id").notNull(),
  initiatedAt: timestamp("initiated_at", { withTimezone: true }).notNull().defaultNow(),
  fromAddress: text("from_address").notNull(),
  toRecipients: json("to_recipients").$type<string[]>().notNull().default([]),
  ccRecipients: json("cc_recipients").$type<string[]>().notNull().default([]),
  subject: text("subject").notNull(),
  attachmentFilenames: json("attachment_filenames").$type<string[]>().notNull().default([]),
  carriersAttempted: json("carriers_attempted").$type<string[]>().notNull().default([]),
  carriersSent: json("carriers_sent").$type<string[]>().notNull().default([]),
  carriersSkipped: json("carriers_skipped").$type<string[]>().notNull().default([]),
  status: text("status").notNull(),
  errorMessage: text("error_message"),
  msMessageId: text("ms_message_id"),
  ipAddress: text("ip_address"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type RfpEmailAuditLog = typeof rfpEmailAuditLogTable.$inferSelect;
export type InsertRfpEmailAuditLog = typeof rfpEmailAuditLogTable.$inferInsert;
