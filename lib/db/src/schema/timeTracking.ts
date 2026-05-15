import { pgTable, serial, text, integer, jsonb, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const timeSessionsTable = pgTable("time_sessions", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  orgId: text("org_id"),
  date: text("date").notNull(),
  totalSeconds: integer("total_seconds").notNull().default(0),
  pageSeconds: jsonb("page_seconds").$type<Record<string, number>>().notNull().default({}),
  lastActiveAt: timestamp("last_active_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("time_sessions_user_date_idx").on(t.userId, t.date)]);

export const timeEntriesTable = pgTable("time_entries", {
  id: serial("id").primaryKey(),
  loggedByUserId: text("logged_by_user_id").notNull(),
  groupId: integer("group_id"),
  groupName: text("group_name"),
  date: text("date").notNull(),
  durationMinutes: integer("duration_minutes").notNull(),
  category: text("category").notNull().default("support"),
  description: text("description"),
  orgId: text("org_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type TimeSession = typeof timeSessionsTable.$inferSelect;
export type TimeEntry = typeof timeEntriesTable.$inferSelect;
