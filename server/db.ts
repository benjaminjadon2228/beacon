import { eq, and, desc, like, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users, hackathons, submissions, favorites, adminLogs, Hackathon, Submission, Favorite } from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// ============ HACKATHON QUERIES ============

export async function getHackathons(filters?: {
  source?: string;
  mode?: string;
  difficulty?: string;
  search?: string;
  limit?: number;
  offset?: number;
}) {
  const db = await getDb();
  if (!db) return [];

  const conditions: any[] = [eq(hackathons.approved, true)];

  if (filters?.source) {
    conditions.push(eq(hackathons.source, filters.source as any));
  }
  if (filters?.mode) {
    conditions.push(eq(hackathons.mode, filters.mode as any));
  }
  if (filters?.difficulty) {
    conditions.push(eq(hackathons.difficulty, filters.difficulty as any));
  }
  if (filters?.search) {
    conditions.push(
      or(
        like(hackathons.title, `%${filters.search}%`),
        like(hackathons.description, `%${filters.search}%`),
        like(hackathons.organizer, `%${filters.search}%`)
      )
    );
  }

  let query: any = db
    .select()
    .from(hackathons)
    .where(and(...conditions))
    .orderBy(desc(hackathons.createdAt));

  if (filters?.limit) {
    query = query.limit(filters.limit);
  }
  if (filters?.offset) {
    query = query.offset(filters.offset);
  }

  return await query;
}

export async function getHackathonById(id: number) {
  const db = await getDb();
  if (!db) return null;

  const result = await db.select().from(hackathons).where(eq(hackathons.id, id)).limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function upsertHackathon(data: any) {
  const db = await getDb();
  if (!db) return null;

  try {
    // Check if hackathon already exists (by title + source)
    const existing = await db
      .select()
      .from(hackathons)
      .where(and(eq(hackathons.title, data.title), eq(hackathons.source, data.source)))
      .limit(1);

    if (existing.length > 0) {
      // Update existing
      const result = await db
        .update(hackathons)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(hackathons.id, existing[0].id));
      return existing[0].id;
    } else {
      // Insert new
      const result = await db.insert(hackathons).values(data);
      return result[0];
    }
  } catch (error) {
    console.error("[Database] Failed to upsert hackathon:", error);
    return null;
  }
}

// ============ SUBMISSION QUERIES ============

export async function createSubmission(data: {
  userId: number;
  url: string;
  title?: string;
  description?: string;
  source?: string;
  extractedData?: any;
}) {
  const db = await getDb();
  if (!db) return null;

  try {
    const result = await db.insert(submissions).values({
      ...data,
      status: 'pending',
    });
    return result[0];
  } catch (error) {
    console.error("[Database] Failed to create submission:", error);
    return null;
  }
}

export async function getPendingSubmissions() {
  const db = await getDb();
  if (!db) return [];

  return await db
    .select()
    .from(submissions)
    .where(eq(submissions.status, 'pending'))
    .orderBy(desc(submissions.createdAt));
}

export async function getSubmissionById(id: number) {
  const db = await getDb();
  if (!db) return null;

  const result = await db.select().from(submissions).where(eq(submissions.id, id)).limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function approveSubmission(id: number) {
  const db = await getDb();
  if (!db) return false;

  try {
    const submission = await getSubmissionById(id);
    if (!submission) return false;

    // Update submission status
    await db.update(submissions).set({ status: 'approved' }).where(eq(submissions.id, id));

    // Create hackathon from submission
    if (submission.extractedData) {
      const extracted = submission.extractedData as any;
      await upsertHackathon({
        title: submission.title || extracted.title,
        description: submission.description || extracted.description,
        url: submission.url,
        source: 'community',
        organizer: extracted.organizer,
        tags: extracted.tags || [],
        prizePool: extracted.prizePool,
        deadline: extracted.deadline,
        mode: extracted.mode || 'online',
        difficulty: extracted.difficulty || 'intermediate',
        approved: true,
      });
    }

    return true;
  } catch (error) {
    console.error("[Database] Failed to approve submission:", error);
    return false;
  }
}

export async function rejectSubmission(id: number, reason: string) {
  const db = await getDb();
  if (!db) return false;

  try {
    await db
      .update(submissions)
      .set({ status: 'rejected', rejectionReason: reason })
      .where(eq(submissions.id, id));
    return true;
  } catch (error) {
    console.error("[Database] Failed to reject submission:", error);
    return false;
  }
}

// ============ FAVORITES QUERIES ============

export async function addFavorite(userId: number, hackathonId: number) {
  const db = await getDb();
  if (!db) return false;

  try {
    // Check if already favorited
    const existing = await db
      .select()
      .from(favorites)
      .where(and(eq(favorites.userId, userId), eq(favorites.hackathonId, hackathonId)))
      .limit(1);

    if (existing.length > 0) return true; // Already favorited

    await db.insert(favorites).values({ userId, hackathonId });
    return true;
  } catch (error) {
    console.error("[Database] Failed to add favorite:", error);
    return false;
  }
}

export async function removeFavorite(userId: number, hackathonId: number) {
  const db = await getDb();
  if (!db) return false;

  try {
    await db
      .delete(favorites)
      .where(and(eq(favorites.userId, userId), eq(favorites.hackathonId, hackathonId)));
    return true;
  } catch (error) {
    console.error("[Database] Failed to remove favorite:", error);
    return false;
  }
}

export async function getUserFavorites(userId: number) {
  const db = await getDb();
  if (!db) return [];

  try {
    const fav = await db
      .select({ hackathonId: favorites.hackathonId })
      .from(favorites)
      .where(eq(favorites.userId, userId));

    const hackathonIds = fav.map((f) => f.hackathonId);
    if (hackathonIds.length === 0) return [];

    return await db
      .select()
      .from(hackathons)
      .where(and(eq(hackathons.approved, true)));
  } catch (error) {
    console.error("[Database] Failed to get user favorites:", error);
    return [];
  }
}

export async function isFavorited(userId: number, hackathonId: number) {
  const db = await getDb();
  if (!db) return false;

  try {
    const result = await db
      .select()
      .from(favorites)
      .where(and(eq(favorites.userId, userId), eq(favorites.hackathonId, hackathonId)))
      .limit(1);

    return result.length > 0;
  } catch (error) {
    console.error("[Database] Failed to check favorite:", error);
    return false;
  }
}

// ============ ADMIN LOG QUERIES ============

export async function logAdminAction(adminId: number, action: string, targetId?: number, targetType?: string, details?: any) {
  const db = await getDb();
  if (!db) return false;

  try {
    await db.insert(adminLogs).values({
      adminId,
      action,
      targetId,
      targetType,
      details,
    });
    return true;
  } catch (error) {
    console.error("[Database] Failed to log admin action:", error);
    return false;
  }
}
