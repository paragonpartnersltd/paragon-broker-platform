import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const agenciesTable = pgTable("agencies", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  street: text("street"),
  city: text("city"),
  state: text("state"),
  zip: text("zip"),
  logoDataUrl: text("logo_data_url"),
  brandPrimary: text("brand_primary"),
  brandSecondary: text("brand_secondary"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export type Agency = typeof agenciesTable.$inferSelect;
export type InsertAgency = typeof agenciesTable.$inferInsert;
