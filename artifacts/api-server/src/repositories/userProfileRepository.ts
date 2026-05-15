import { db, userProfilesTable } from "@workspace/db";
import { eq } from "drizzle-orm";

type ProfileRow = typeof userProfilesTable.$inferSelect;
type ProfileInsert = typeof userProfilesTable.$inferInsert;

export const userProfileRepository = {
  findByClerkId(clerkUserId: string): Promise<ProfileRow | undefined> {
    return db
      .select()
      .from(userProfilesTable)
      .where(eq(userProfilesTable.clerkUserId, clerkUserId))
      .then((rows) => rows[0]);
  },

  findAll(): Promise<ProfileRow[]> {
    return db.select().from(userProfilesTable);
  },

  findByRole(role: string): Promise<ProfileRow[]> {
    return db
      .select()
      .from(userProfilesTable)
      .where(eq(userProfilesTable.role, role));
  },

  findBrokersByRepId(repClerkUserId: string): Promise<ProfileRow[]> {
    return db
      .select()
      .from(userProfilesTable)
      .where(eq(userProfilesTable.assignedRepId, repClerkUserId));
  },

  upsert(data: Omit<ProfileInsert, "id" | "createdAt" | "updatedAt">): Promise<ProfileRow> {
    return db
      .insert(userProfilesTable)
      .values(data)
      .onConflictDoUpdate({
        target: userProfilesTable.clerkUserId,
        set: {
          name: data.name,
          email: data.email,
          lastSeenAt: data.lastSeenAt,
          updatedAt: new Date(),
        },
      })
      .returning()
      .then((rows) => rows[0]);
  },

  update(clerkUserId: string, data: Partial<ProfileInsert>): Promise<ProfileRow | undefined> {
    return db
      .update(userProfilesTable)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(userProfilesTable.clerkUserId, clerkUserId))
      .returning()
      .then((rows) => rows[0]);
  },
};
