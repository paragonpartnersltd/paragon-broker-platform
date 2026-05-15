import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const carrierLogosTable = pgTable("carrier_logos", {
  id: serial("id").primaryKey(),
  carrierName: text("carrier_name").notNull().unique(),
  logoDataUrl: text("logo_data_url").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const carrierContactsTable = pgTable("carrier_contacts", {
  id: serial("id").primaryKey(),
  carrierName: text("carrier_name").notNull(),
  contactName: text("contact_name"),
  email: text("email").notNull(),
  department: text("department").notNull().default("Eligibility"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const carrierDocumentsTable = pgTable("carrier_documents", {
  id: serial("id").primaryKey(),
  carrierName: text("carrier_name").notNull(),
  title: text("title").notNull(),
  category: text("category").notNull().default("other"),
  fileName: text("file_name").notNull(),
  mimeType: text("mime_type").notNull().default("application/octet-stream"),
  fileData: text("file_data").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});
