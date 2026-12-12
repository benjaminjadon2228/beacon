// server/_core/vercel.ts
import "dotenv/config";
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";

// shared/const.ts
var COOKIE_NAME = "app_session_id";
var ONE_YEAR_MS = 1e3 * 60 * 60 * 24 * 365;
var AXIOS_TIMEOUT_MS = 3e4;
var UNAUTHED_ERR_MSG = "Please login (10001)";
var NOT_ADMIN_ERR_MSG = "You do not have required permission (10002)";
var OAUTH_STATE_COOKIE = "__Host-oauth_state";
var decodeOAuthState = (state) => {
  let decoded;
  try {
    decoded = atob(state);
  } catch {
    return { redirectUri: "" };
  }
  try {
    const parsed = JSON.parse(decoded);
    if (parsed && typeof parsed.redirectUri === "string") return parsed;
  } catch {
  }
  return { redirectUri: decoded };
};

// server/_core/oauth.ts
import { parse as parseCookieHeader2 } from "cookie";

// server/db.ts
import { eq, and, desc, like, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";

// drizzle/schema.ts
import { int, mysqlEnum, mysqlTable, text, timestamp, varchar, boolean, json } from "drizzle-orm/mysql-core";
import { relations } from "drizzle-orm";
var users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull()
});
var hackathons = mysqlTable("hackathons", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  prizePool: varchar("prizePool", { length: 100 }),
  deadline: timestamp("deadline"),
  startDate: timestamp("startDate"),
  endDate: timestamp("endDate"),
  location: varchar("location", { length: 255 }),
  mode: mysqlEnum("mode", ["online", "in-person", "hybrid"]).default("online"),
  difficulty: mysqlEnum("difficulty", ["beginner", "intermediate", "advanced"]).default("intermediate"),
  url: text("url").notNull(),
  source: mysqlEnum("source", ["devpost", "google-search", "community", "manual"]).default("manual"),
  organizer: varchar("organizer", { length: 255 }),
  tags: json("tags").$type().default([]),
  submissionCount: int("submissionCount").default(0),
  approved: boolean("approved").default(true),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var submissions = mysqlTable("submissions", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  url: text("url").notNull(),
  title: varchar("title", { length: 255 }),
  description: text("description"),
  source: varchar("source", { length: 100 }),
  extractedData: json("extractedData"),
  status: mysqlEnum("status", ["pending", "approved", "rejected"]).default("pending"),
  rejectionReason: text("rejectionReason"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var favorites = mysqlTable("favorites", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  hackathonId: int("hackathonId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
});
var adminLogs = mysqlTable("adminLogs", {
  id: int("id").autoincrement().primaryKey(),
  adminId: int("adminId").notNull(),
  action: varchar("action", { length: 100 }).notNull(),
  targetId: int("targetId"),
  targetType: varchar("targetType", { length: 50 }),
  details: json("details"),
  createdAt: timestamp("createdAt").defaultNow().notNull()
});
var usersRelations = relations(users, ({ many }) => ({
  submissions: many(submissions),
  favorites: many(favorites),
  adminLogs: many(adminLogs)
}));
var submissionsRelations = relations(submissions, ({ one }) => ({
  user: one(users, {
    fields: [submissions.userId],
    references: [users.id]
  })
}));
var favoritesRelations = relations(favorites, ({ one }) => ({
  user: one(users, {
    fields: [favorites.userId],
    references: [users.id]
  }),
  hackathon: one(hackathons, {
    fields: [favorites.hackathonId],
    references: [hackathons.id]
  })
}));
var adminLogsRelations = relations(adminLogs, ({ one }) => ({
  admin: one(users, {
    fields: [adminLogs.adminId],
    references: [users.id]
  })
}));

// server/_core/env.ts
var ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? ""
};

// server/db.ts
var _db = null;
async function getDb() {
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
async function upsertUser(user) {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }
  try {
    const values = {
      openId: user.openId
    };
    const updateSet = {};
    const textFields = ["name", "email", "loginMethod"];
    const assignNullable = (field) => {
      const value = user[field];
      if (value === void 0) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };
    textFields.forEach(assignNullable);
    if (user.lastSignedIn !== void 0) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== void 0) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }
    if (!values.lastSignedIn) {
      values.lastSignedIn = /* @__PURE__ */ new Date();
    }
    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = /* @__PURE__ */ new Date();
    }
    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}
async function getUserByOpenId(openId) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return void 0;
  }
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : void 0;
}
async function getHackathons(filters) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [eq(hackathons.approved, true)];
  if (filters?.source) {
    conditions.push(eq(hackathons.source, filters.source));
  }
  if (filters?.mode) {
    conditions.push(eq(hackathons.mode, filters.mode));
  }
  if (filters?.difficulty) {
    conditions.push(eq(hackathons.difficulty, filters.difficulty));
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
  let query = db.select().from(hackathons).where(and(...conditions)).orderBy(desc(hackathons.createdAt));
  if (filters?.limit) {
    query = query.limit(filters.limit);
  }
  if (filters?.offset) {
    query = query.offset(filters.offset);
  }
  return await query;
}
async function getHackathonById(id) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(hackathons).where(eq(hackathons.id, id)).limit(1);
  return result.length > 0 ? result[0] : null;
}
async function upsertHackathon(data) {
  const db = await getDb();
  if (!db) return null;
  try {
    const existing = await db.select().from(hackathons).where(and(eq(hackathons.title, data.title), eq(hackathons.source, data.source))).limit(1);
    if (existing.length > 0) {
      const result = await db.update(hackathons).set({ ...data, updatedAt: /* @__PURE__ */ new Date() }).where(eq(hackathons.id, existing[0].id));
      return existing[0].id;
    } else {
      const result = await db.insert(hackathons).values(data);
      return result[0];
    }
  } catch (error) {
    console.error("[Database] Failed to upsert hackathon:", error);
    return null;
  }
}
async function createSubmission(data) {
  const db = await getDb();
  if (!db) return null;
  try {
    const result = await db.insert(submissions).values({
      ...data,
      status: "pending"
    });
    return result[0];
  } catch (error) {
    console.error("[Database] Failed to create submission:", error);
    return null;
  }
}
async function getPendingSubmissions() {
  const db = await getDb();
  if (!db) return [];
  return await db.select().from(submissions).where(eq(submissions.status, "pending")).orderBy(desc(submissions.createdAt));
}
async function getSubmissionById(id) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(submissions).where(eq(submissions.id, id)).limit(1);
  return result.length > 0 ? result[0] : null;
}
async function approveSubmission(id) {
  const db = await getDb();
  if (!db) return false;
  try {
    const submission = await getSubmissionById(id);
    if (!submission) return false;
    await db.update(submissions).set({ status: "approved" }).where(eq(submissions.id, id));
    if (submission.extractedData) {
      const extracted = submission.extractedData;
      await upsertHackathon({
        title: submission.title || extracted.title,
        description: submission.description || extracted.description,
        url: submission.url,
        source: "community",
        organizer: extracted.organizer,
        tags: extracted.tags || [],
        prizePool: extracted.prizePool,
        deadline: extracted.deadline,
        mode: extracted.mode || "online",
        difficulty: extracted.difficulty || "intermediate",
        approved: true
      });
    }
    return true;
  } catch (error) {
    console.error("[Database] Failed to approve submission:", error);
    return false;
  }
}
async function rejectSubmission(id, reason) {
  const db = await getDb();
  if (!db) return false;
  try {
    await db.update(submissions).set({ status: "rejected", rejectionReason: reason }).where(eq(submissions.id, id));
    return true;
  } catch (error) {
    console.error("[Database] Failed to reject submission:", error);
    return false;
  }
}
async function addFavorite(userId, hackathonId) {
  const db = await getDb();
  if (!db) return false;
  try {
    const existing = await db.select().from(favorites).where(and(eq(favorites.userId, userId), eq(favorites.hackathonId, hackathonId))).limit(1);
    if (existing.length > 0) return true;
    await db.insert(favorites).values({ userId, hackathonId });
    return true;
  } catch (error) {
    console.error("[Database] Failed to add favorite:", error);
    return false;
  }
}
async function removeFavorite(userId, hackathonId) {
  const db = await getDb();
  if (!db) return false;
  try {
    await db.delete(favorites).where(and(eq(favorites.userId, userId), eq(favorites.hackathonId, hackathonId)));
    return true;
  } catch (error) {
    console.error("[Database] Failed to remove favorite:", error);
    return false;
  }
}
async function getUserFavorites(userId) {
  const db = await getDb();
  if (!db) return [];
  try {
    const fav = await db.select({ hackathonId: favorites.hackathonId }).from(favorites).where(eq(favorites.userId, userId));
    const hackathonIds = fav.map((f) => f.hackathonId);
    if (hackathonIds.length === 0) return [];
    return await db.select().from(hackathons).where(and(eq(hackathons.approved, true)));
  } catch (error) {
    console.error("[Database] Failed to get user favorites:", error);
    return [];
  }
}
async function isFavorited(userId, hackathonId) {
  const db = await getDb();
  if (!db) return false;
  try {
    const result = await db.select().from(favorites).where(and(eq(favorites.userId, userId), eq(favorites.hackathonId, hackathonId))).limit(1);
    return result.length > 0;
  } catch (error) {
    console.error("[Database] Failed to check favorite:", error);
    return false;
  }
}
async function logAdminAction(adminId, action, targetId, targetType, details) {
  const db = await getDb();
  if (!db) return false;
  try {
    await db.insert(adminLogs).values({
      adminId,
      action,
      targetId,
      targetType,
      details
    });
    return true;
  } catch (error) {
    console.error("[Database] Failed to log admin action:", error);
    return false;
  }
}

// server/_core/cookies.ts
function isSecureRequest(req) {
  if (req.protocol === "https") return true;
  const forwardedProto = req.headers["x-forwarded-proto"];
  if (!forwardedProto) return false;
  const protoList = Array.isArray(forwardedProto) ? forwardedProto : forwardedProto.split(",");
  return protoList.some((proto) => proto.trim().toLowerCase() === "https");
}
function getSessionCookieOptions(req) {
  return {
    httpOnly: true,
    path: "/",
    sameSite: "none",
    secure: isSecureRequest(req)
  };
}

// shared/_core/errors.ts
var HttpError = class extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.name = "HttpError";
  }
};
var ForbiddenError = (msg) => new HttpError(403, msg);

// server/_core/sdk.ts
import axios from "axios";
import { parse as parseCookieHeader } from "cookie";
import { SignJWT, jwtVerify } from "jose";
var isNonEmptyString = (value) => typeof value === "string" && value.length > 0;
var EXCHANGE_TOKEN_PATH = `/webdev.v1.WebDevAuthPublicService/ExchangeToken`;
var GET_USER_INFO_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfo`;
var GET_USER_INFO_WITH_JWT_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfoWithJwt`;
var OAuthService = class {
  constructor(client) {
    this.client = client;
    console.log("[OAuth] Initialized with baseURL:", ENV.oAuthServerUrl);
    if (!ENV.oAuthServerUrl) {
      console.error(
        "[OAuth] ERROR: OAUTH_SERVER_URL is not configured! Set OAUTH_SERVER_URL environment variable."
      );
    }
  }
  decodeState(state) {
    return decodeOAuthState(state).redirectUri;
  }
  async getTokenByCode(code, state) {
    const payload = {
      clientId: ENV.appId,
      grantType: "authorization_code",
      code,
      redirectUri: this.decodeState(state)
    };
    const { data } = await this.client.post(
      EXCHANGE_TOKEN_PATH,
      payload
    );
    return data;
  }
  async getUserInfoByToken(token) {
    const { data } = await this.client.post(
      GET_USER_INFO_PATH,
      {
        accessToken: token.accessToken
      }
    );
    return data;
  }
};
var createOAuthHttpClient = () => axios.create({
  baseURL: ENV.oAuthServerUrl,
  timeout: AXIOS_TIMEOUT_MS
});
var SDKServer = class {
  client;
  oauthService;
  constructor(client = createOAuthHttpClient()) {
    this.client = client;
    this.oauthService = new OAuthService(this.client);
  }
  deriveLoginMethod(platforms, fallback) {
    if (fallback && fallback.length > 0) return fallback;
    if (!Array.isArray(platforms) || platforms.length === 0) return null;
    const set = new Set(
      platforms.filter((p) => typeof p === "string")
    );
    if (set.has("REGISTERED_PLATFORM_EMAIL")) return "email";
    if (set.has("REGISTERED_PLATFORM_GOOGLE")) return "google";
    if (set.has("REGISTERED_PLATFORM_APPLE")) return "apple";
    if (set.has("REGISTERED_PLATFORM_MICROSOFT") || set.has("REGISTERED_PLATFORM_AZURE"))
      return "microsoft";
    if (set.has("REGISTERED_PLATFORM_GITHUB")) return "github";
    const first = Array.from(set)[0];
    return first ? first.toLowerCase() : null;
  }
  /**
   * Exchange OAuth authorization code for access token
   * @example
   * const tokenResponse = await sdk.exchangeCodeForToken(code, state);
   */
  async exchangeCodeForToken(code, state) {
    return this.oauthService.getTokenByCode(code, state);
  }
  /**
   * Get user information using access token
   * @example
   * const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
   */
  async getUserInfo(accessToken) {
    const data = await this.oauthService.getUserInfoByToken({
      accessToken
    });
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  parseCookies(cookieHeader) {
    if (!cookieHeader) {
      return /* @__PURE__ */ new Map();
    }
    const parsed = parseCookieHeader(cookieHeader);
    return new Map(Object.entries(parsed));
  }
  getSessionSecret() {
    const secret = ENV.cookieSecret;
    return new TextEncoder().encode(secret);
  }
  /**
   * Create a session token for a Manus user openId
   * @example
   * const sessionToken = await sdk.createSessionToken(userInfo.openId);
   */
  async createSessionToken(openId, options = {}) {
    return this.signSession(
      {
        openId,
        appId: ENV.appId,
        name: options.name || ""
      },
      options
    );
  }
  async signSession(payload, options = {}) {
    const issuedAt = Date.now();
    const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
    const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1e3);
    const secretKey = this.getSessionSecret();
    return new SignJWT({
      openId: payload.openId,
      appId: payload.appId,
      name: payload.name
    }).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setExpirationTime(expirationSeconds).sign(secretKey);
  }
  async verifySession(cookieValue) {
    if (!cookieValue) {
      console.warn("[Auth] Missing session cookie");
      return null;
    }
    try {
      const secretKey = this.getSessionSecret();
      const { payload } = await jwtVerify(cookieValue, secretKey, {
        algorithms: ["HS256"]
      });
      const { openId, appId, name } = payload;
      if (!isNonEmptyString(openId) || !isNonEmptyString(appId) || !isNonEmptyString(name)) {
        console.warn("[Auth] Session payload missing required fields");
        return null;
      }
      return {
        openId,
        appId,
        name
      };
    } catch (error) {
      console.warn("[Auth] Session verification failed", String(error));
      return null;
    }
  }
  async getUserInfoWithJwt(jwtToken) {
    const payload = {
      jwtToken,
      projectId: ENV.appId
    };
    const { data } = await this.client.post(
      GET_USER_INFO_WITH_JWT_PATH,
      payload
    );
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  async authenticateRequest(req) {
    const cookies = this.parseCookies(req.headers.cookie);
    let sessionToken = cookies.get(COOKIE_NAME);
    if (!sessionToken) {
      const authHeader = req.headers.authorization;
      if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
        sessionToken = authHeader.slice(7);
      }
    }
    const session = await this.verifySession(sessionToken);
    if (!session) {
      throw ForbiddenError("Invalid session cookie");
    }
    if (session.openId.startsWith(CRON_OPEN_ID_PREFIX)) {
      const userInfo = await this.getUserInfoWithJwt(sessionToken ?? "");
      const taskUid = userInfo.taskUid ?? null;
      if (!taskUid) {
        throw ForbiddenError("Cron session missing task_uid");
      }
      return buildCronUser(userInfo);
    }
    const sessionUserId = session.openId;
    const signedInAt = /* @__PURE__ */ new Date();
    let user = await getUserByOpenId(sessionUserId);
    if (!user) {
      try {
        const userInfo = await this.getUserInfoWithJwt(sessionToken ?? "");
        await upsertUser({
          openId: userInfo.openId,
          name: userInfo.name || null,
          email: userInfo.email ?? null,
          loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
          lastSignedIn: signedInAt
        });
        user = await getUserByOpenId(userInfo.openId);
      } catch (error) {
        console.error("[Auth] Failed to sync user from OAuth:", error);
        throw ForbiddenError("Failed to sync user info");
      }
    }
    if (!user) {
      throw ForbiddenError("User not found");
    }
    await upsertUser({
      openId: user.openId,
      lastSignedIn: signedInAt
    });
    return user;
  }
};
var CRON_OPEN_ID_PREFIX = "cron_";
function buildCronUser(userInfo) {
  const now = /* @__PURE__ */ new Date();
  return {
    id: -1,
    openId: userInfo.openId,
    name: userInfo.name || "Manus Scheduled Task",
    email: null,
    loginMethod: null,
    role: "user",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
    taskUid: userInfo.taskUid ?? void 0,
    isCron: true
  };
}
var sdk = new SDKServer();

// server/_core/oauth.ts
function getQueryParam(req, key) {
  const value = req.query[key];
  return typeof value === "string" ? value : void 0;
}
function registerOAuthRoutes(app2) {
  app2.get("/api/oauth/callback", async (req, res) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }
    const { nonce } = decodeOAuthState(state);
    const expectedNonce = parseCookieHeader2(req.headers.cookie ?? "")[OAUTH_STATE_COOKIE];
    if (!nonce || nonce !== expectedNonce) {
      res.status(403).json({ error: "invalid oauth state" });
      return;
    }
    res.clearCookie(OAUTH_STATE_COOKIE, { path: "/", secure: true, sameSite: "none" });
    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
      if (!userInfo.openId) {
        res.status(400).json({ error: "openId missing from user info" });
        return;
      }
      await upsertUser({
        openId: userInfo.openId,
        name: userInfo.name || null,
        email: userInfo.email ?? null,
        loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
        lastSignedIn: /* @__PURE__ */ new Date()
      });
      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS
      });
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
      res.redirect(302, "/");
    } catch (error) {
      console.error("[OAuth] Callback failed", error);
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });
}

// server/_core/storageProxy.ts
function registerStorageProxy(app2) {
  app2.get("/manus-storage/*", async (req, res) => {
    const key = req.params[0];
    if (!key) {
      res.status(400).send("Missing storage key");
      return;
    }
    if (!ENV.forgeApiUrl || !ENV.forgeApiKey) {
      res.status(500).send("Storage proxy not configured");
      return;
    }
    try {
      const forgeUrl = new URL(
        "v1/storage/presign/get",
        ENV.forgeApiUrl.replace(/\/+$/, "") + "/"
      );
      forgeUrl.searchParams.set("path", key);
      const forgeResp = await fetch(forgeUrl, {
        headers: { Authorization: `Bearer ${ENV.forgeApiKey}` }
      });
      if (!forgeResp.ok) {
        const body = await forgeResp.text().catch(() => "");
        console.error(`[StorageProxy] forge error: ${forgeResp.status} ${body}`);
        res.status(502).send("Storage backend error");
        return;
      }
      const { url } = await forgeResp.json();
      if (!url) {
        res.status(502).send("Empty signed URL from backend");
        return;
      }
      res.set("Cache-Control", "no-store");
      res.redirect(307, url);
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      res.status(502).send("Storage proxy error");
    }
  });
}

// server/services/beacon/store.ts
import { readFile, writeFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import path from "path";

// server/services/beacon/hygiene.ts
var BOILERPLATE_PATTERNS = [
  /\bsee listing\b/gi,
  /\bview listing\b/gi,
  /\bread more\b/gi,
  /\bclick here\b/gi,
  /\blearn more\b/gi,
  /\bsign up now\b/gi,
  /\bregister here\b/gi,
  /\b(twilio|devpost|devfolio|unstop|mlh|linkedin|instagram)\s+online\b/gi
];
var THROWBACK_RE = /\b(throwback|tbt|recap|memories|last year|highlights from|aftermovie)\b/i;
var HACKATHON_CONTEXT_RE = /\b(hackathon|buildathon|ideathon|register|registration|deadline|submit|prize|tracks)\b/i;
var DATE_MENTION_RE = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(?:\s*[-–—]\s*\d{1,2})?(?:,?\s*\d{4})?|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/i;
function scrubText(input) {
  if (!input) return "";
  let out = input;
  for (const pat of BOILERPLATE_PATTERNS) {
    out = out.replace(pat, " ");
  }
  return out.replace(/\s+/g, " ").trim();
}
function parseEventEndDate(dateStr) {
  if (!dateStr) return null;
  const cleaned = scrubText(dateStr);
  if (!cleaned || /^(upcoming|rolling|tbd|ongoing)$/i.test(cleaned)) return null;
  const rangeMatch = cleaned.match(
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}\s*[-–—]\s*(\d{1,2})(?:,?\s*(\d{4}))?/i
  );
  if (rangeMatch) {
    const year = rangeMatch[3] || String((/* @__PURE__ */ new Date()).getFullYear());
    const d = /* @__PURE__ */ new Date(`${rangeMatch[1]} ${rangeMatch[2]}, ${year} 23:59:59`);
    if (!isNaN(d.getTime())) return d;
  }
  const direct = new Date(cleaned);
  if (!isNaN(direct.getTime())) {
    direct.setHours(23, 59, 59, 999);
    return direct;
  }
  return null;
}
function isInstagramUrl(url) {
  if (!url) return false;
  try {
    return new URL(url).hostname.toLowerCase().includes("instagram.com");
  } catch {
    return url.toLowerCase().includes("instagram.com");
  }
}
function isHackathonEligible(item, now = /* @__PURE__ */ new Date()) {
  const end = parseEventEndDate(item.endDate) || parseEventEndDate(item.deadline) || parseEventEndDate(item.date);
  if (end && end.getTime() < now.getTime()) {
    return false;
  }
  const maxDays = Number(process.env.MAX_EVENT_HORIZON_DAYS || "0");
  if (maxDays > 0 && end) {
    const horizonMs = maxDays * 24 * 60 * 60 * 1e3;
    if (end.getTime() - now.getTime() > horizonMs) {
      return false;
    }
  }
  const refDateStr = item.publishedAt || item.addedAt;
  if (refDateStr) {
    const refTime = new Date(refDateStr).getTime();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1e3;
    if (!isNaN(refTime) && now.getTime() - refTime > sevenDaysMs && !end) {
      return false;
    }
  }
  if (isInstagramUrl(item.url)) {
    const combined = `${item.title || ""} ${item.description || ""} ${item.date || ""} ${(item.tags || []).join(" ")}`;
    if (THROWBACK_RE.test(combined)) return false;
    if (!HACKATHON_CONTEXT_RE.test(combined)) return false;
    if (!end && !DATE_MENTION_RE.test(combined)) return false;
  }
  return true;
}
function sanitizeHackathonItem(item) {
  const cleanTitle = scrubText(item.title) || "Hackathon";
  const cleanOrg = scrubText(item.org) || "Organizer";
  const cleanDate = scrubText(item.date) || "Upcoming";
  const cleanPlace = scrubText(item.place) || (item.mode === "Online" ? "Online" : "");
  const cleanTags = (item.tags || []).map((t2) => scrubText(t2)).filter((t2) => t2.length > 0 && t2.length <= 28).slice(0, 4);
  return {
    ...item,
    title: cleanTitle,
    org: cleanOrg,
    date: cleanDate,
    place: cleanPlace,
    tags: cleanTags
  };
}

// server/services/beacon/store.ts
var BUNDLED_DATA_DIR = path.resolve(process.cwd(), "server", "data");
var DATA_DIR = process.env.VERCEL ? "/tmp/beacon-data" : BUNDLED_DATA_DIR;
var DB_FILE = path.join(DATA_DIR, "hackathons.json");
var cache = [];
function normalizeKey(item) {
  return `${item.title}`.trim().toLowerCase().replace(/\s+/g, " ") + "|" + item.source;
}
function normalizeUrl(rawUrl) {
  try {
    const u = new URL(rawUrl.trim());
    u.hostname = u.hostname.toLowerCase();
    const stripParams = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid", "ref"];
    for (const p of stripParams) u.searchParams.delete(p);
    u.hash = "";
    let out = u.toString();
    if (out.endsWith("/") && u.pathname !== "/") {
      out = out.slice(0, -1);
    }
    return out;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}
function hasUrl(rawUrl) {
  const target = normalizeUrl(rawUrl);
  return cache.some((item) => item.url && normalizeUrl(item.url) === target);
}
async function loadStore() {
  await mkdir(DATA_DIR, { recursive: true });
  const seedFile = path.join(BUNDLED_DATA_DIR, "hackathons.json");
  const sourceFile = existsSync(DB_FILE) ? DB_FILE : existsSync(seedFile) ? seedFile : null;
  if (sourceFile) {
    try {
      const raw = await readFile(sourceFile, "utf-8");
      const parsed = JSON.parse(raw);
      cache = parsed.map(sanitizeHackathonItem).filter((item) => isHackathonEligible(item));
      if (cache.length !== parsed.length || sourceFile !== DB_FILE) {
        await persist();
      }
    } catch {
      cache = [];
    }
  }
  return cache;
}
async function persist() {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DB_FILE, JSON.stringify(cache, null, 2), "utf-8");
}
async function upsertMany(items) {
  const byKey = new Map(cache.map((i) => [normalizeKey(i), i]));
  for (const rawItem of items) {
    const clean = sanitizeHackathonItem(rawItem);
    if (!isHackathonEligible(clean)) continue;
    byKey.set(normalizeKey(clean), { ...byKey.get(normalizeKey(clean)), ...clean });
  }
  cache = Array.from(byKey.values()).filter((item) => isHackathonEligible(item)).sort((a, b) => new Date(b.addedAt || 0).getTime() - new Date(a.addedAt || 0).getTime());
  await persist();
  return cache;
}
async function upsertOne(item) {
  return upsertMany([item]);
}
function getAll({
  source,
  mode,
  difficulty
} = {}) {
  const active = cache.filter((item) => isHackathonEligible(item));
  if (active.length !== cache.length) {
    cache = active;
    persist().catch(() => {
    });
  }
  return active.filter(
    (h) => (!source || source === "all" || h.source === source) && (!mode || mode === "all" || h.mode === mode) && (!difficulty || difficulty === "all" || h.difficulty === difficulty)
  );
}
function stats() {
  return {
    total: cache.length,
    bySource: cache.reduce((acc, h) => {
      acc[h.source] = (acc[h.source] || 0) + 1;
      return acc;
    }, {})
  };
}

// server/services/beacon/keyManager.ts
function maskKey(key) {
  if (!key || key.length < 10) return "***";
  return `${key.slice(0, 6)}...${key.slice(-4)}`;
}
var KeyPool = class {
  constructor(service, rawKeys) {
    this.service = service;
    const unique = Array.from(new Set(rawKeys.map((k) => k.trim()).filter(Boolean)));
    this.entries = unique.map((key) => ({
      key,
      masked: maskKey(key),
      status: "healthy",
      cooldownUntil: 0,
      failures: 0
    }));
  }
  entries = [];
  cursor = 0;
  refreshCooldowns() {
    const now = Date.now();
    for (const entry of this.entries) {
      if (entry.status === "cooldown" && entry.cooldownUntil <= now) {
        entry.status = "healthy";
        entry.cooldownUntil = 0;
        entry.failures = 0;
        console.log(`[keyManager:${this.service}] key ${entry.masked} recovered from cooldown`);
      }
    }
  }
  getNextKey() {
    this.refreshCooldowns();
    if (this.entries.length === 0) return null;
    const total = this.entries.length;
    for (let i = 0; i < total; i++) {
      const idx = (this.cursor + i) % total;
      const entry = this.entries[idx];
      if (entry.status === "healthy") {
        this.cursor = (idx + 1) % total;
        return entry.key;
      }
    }
    return null;
  }
  reportSuccess(key) {
    const entry = this.entries.find((e) => e.key === key);
    if (entry) {
      entry.status = "healthy";
      entry.failures = 0;
      entry.lastError = void 0;
    }
  }
  reportFailure(key, err) {
    const entry = this.entries.find((e) => e.key === key);
    if (!entry) return;
    const status = err.status;
    const msg = (err.message || "").toLowerCase();
    entry.failures += 1;
    entry.lastError = err.message || `HTTP ${status || "error"}`;
    if (status === 401 || status === 403 || msg.includes("invalid api key") || msg.includes("unauthorized")) {
      entry.status = "invalid";
      console.error(`[keyManager:${this.service}] key ${entry.masked} marked INVALID: ${entry.lastError}`);
    } else if (status === 402 || msg.includes("quota") || msg.includes("credit") || msg.includes("billing") || msg.includes("exhausted")) {
      entry.status = "exhausted";
      entry.cooldownUntil = Date.now() + 60 * 60 * 1e3;
      console.error(`[keyManager:${this.service}] key ${entry.masked} marked EXHAUSTED: ${entry.lastError}`);
    } else if (status === 429 || msg.includes("rate limit")) {
      entry.status = "cooldown";
      entry.cooldownUntil = Date.now() + 3 * 60 * 1e3;
      console.warn(`[keyManager:${this.service}] key ${entry.masked} rate-limited (3m cooldown)`);
    } else {
      entry.status = "cooldown";
      entry.cooldownUntil = Date.now() + 2 * 60 * 1e3;
      console.warn(`[keyManager:${this.service}] key ${entry.masked} transient failure (2m cooldown): ${entry.lastError}`);
    }
  }
  getHealth() {
    this.refreshCooldowns();
    const now = Date.now();
    const healthy = this.entries.filter((e) => e.status === "healthy").length;
    return {
      service: this.service,
      total: this.entries.length,
      healthy,
      degraded: this.entries.length - healthy,
      usable: healthy > 0,
      keys: this.entries.map((e) => ({
        masked: e.masked,
        status: e.status,
        lastError: e.lastError,
        cooldownRemainingSec: e.status === "cooldown" && e.cooldownUntil > now ? Math.ceil((e.cooldownUntil - now) / 1e3) : void 0
      }))
    };
  }
};
function parseKeys(primary, fallback) {
  const list = (primary || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (list.length > 0) return list;
  if (fallback?.trim()) return [fallback.trim()];
  return [];
}
var tavilyPool = null;
var groqPool = null;
var geminiPool = null;
var openrouterPool = null;
function getTavilyPool() {
  if (!tavilyPool) tavilyPool = new KeyPool("tavily", parseKeys(process.env.TAVILY_API_KEYS));
  return tavilyPool;
}
function getGroqPool() {
  if (!groqPool) groqPool = new KeyPool("groq", parseKeys(process.env.GROQ_API_KEYS));
  return groqPool;
}
function getGeminiPool() {
  if (!geminiPool) geminiPool = new KeyPool("gemini", parseKeys(process.env.GEMINI_API_KEYS));
  return geminiPool;
}
function getOpenRouterPool() {
  if (!openrouterPool) openrouterPool = new KeyPool("openrouter", parseKeys(process.env.OPENROUTER_API_KEYS));
  return openrouterPool;
}
function getSystemMaintenanceState() {
  const tavily = getTavilyPool().getHealth();
  const groq = getGroqPool().getHealth();
  const gemini = getGeminiPool().getHealth();
  const openrouter = getOpenRouterPool().getHealth();
  const tavilyDown = !tavily.usable;
  const llmUsable = groq.usable || gemini.usable || openrouter.usable;
  const llmDown = !llmUsable;
  if (!tavilyDown && !llmDown) {
    return {
      maintenance: false,
      failedService: null,
      reason: null,
      tavily,
      llm: { usable: true, groq, gemini, openrouter }
    };
  }
  const failedService = tavilyDown && llmDown ? "both" : tavilyDown ? "tavily" : "llm";
  const reasons = [];
  if (tavilyDown) {
    reasons.push(
      tavily.total === 0 ? "Tavily search pool has no configured API keys." : "All Tavily search API keys are exhausted, invalid, or in cooldown."
    );
  }
  if (llmDown) {
    reasons.push("All free LLM providers (Groq, Gemini, OpenRouter) are exhausted, invalid, or in cooldown.");
  }
  return {
    maintenance: true,
    failedService,
    reason: reasons.join(" "),
    tavily,
    llm: { usable: llmUsable, groq, gemini, openrouter }
  };
}

// server/services/beacon/llmClient.ts
async function callGroq(apiKey, model, opts) {
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      signal: AbortSignal.timeout(15e3),
      body: JSON.stringify({
        model,
        max_tokens: opts.maxTokens ?? 800,
        temperature: opts.temperature ?? 0.2,
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user }
        ]
      })
    });
    if (!res.ok) {
      const msg = await res.text().catch(() => `HTTP ${res.status}`);
      return { ok: false, status: res.status, message: msg };
    }
    const data = await res.json();
    const text2 = data?.choices?.[0]?.message?.content?.trim() || "";
    return { ok: true, text: text2 };
  } catch (err) {
    return { ok: false, message: err?.message || "Groq request failed" };
  }
}
async function callGemini(apiKey, opts) {
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(15e3),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: [{ role: "user", parts: [{ text: opts.user }] }],
        generationConfig: {
          maxOutputTokens: opts.maxTokens ?? 800,
          temperature: opts.temperature ?? 0.2
        }
      })
    });
    if (!res.ok) {
      const msg = await res.text().catch(() => `HTTP ${res.status}`);
      return { ok: false, status: res.status, message: msg };
    }
    const data = await res.json();
    const text2 = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
    return { ok: true, text: text2 };
  } catch (err) {
    return { ok: false, message: err?.message || "Gemini request failed" };
  }
}
async function callOpenRouter(apiKey, opts) {
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://beacon.local",
        "X-Title": "Beacon Hackathon Tracker"
      },
      signal: AbortSignal.timeout(2e4),
      body: JSON.stringify({
        model: "openrouter/free",
        max_tokens: opts.maxTokens ?? 800,
        temperature: opts.temperature ?? 0.2,
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user }
        ]
      })
    });
    if (!res.ok) {
      const msg = await res.text().catch(() => `HTTP ${res.status}`);
      return { ok: false, status: res.status, message: msg };
    }
    const data = await res.json();
    const text2 = data?.choices?.[0]?.message?.content?.trim() || "";
    return { ok: true, text: text2 };
  } catch (err) {
    return { ok: false, message: err?.message || "OpenRouter request failed" };
  }
}
async function generateCompletion(opts) {
  const groqPool2 = getGroqPool();
  const groqKey = groqPool2.getNextKey();
  if (groqKey) {
    let res = await callGroq(groqKey, "llama-3.1-8b-instant", opts);
    if (!res.ok && res.status === 429) {
      res = await callGroq(groqKey, "qwen/qwen3-32b", opts);
    }
    if (res.ok && res.text) {
      groqPool2.reportSuccess(groqKey);
      return { text: res.text, provider: "groq" };
    }
    groqPool2.reportFailure(groqKey, { status: res.ok ? void 0 : res.status, message: res.ok ? "Empty response" : res.message });
  }
  const geminiPool2 = getGeminiPool();
  const geminiKey = geminiPool2.getNextKey();
  if (geminiKey) {
    const res = await callGemini(geminiKey, opts);
    if (res.ok && res.text) {
      geminiPool2.reportSuccess(geminiKey);
      return { text: res.text, provider: "gemini" };
    }
    geminiPool2.reportFailure(geminiKey, { status: res.ok ? void 0 : res.status, message: res.ok ? "Empty response" : res.message });
  }
  const orPool = getOpenRouterPool();
  const orKey = orPool.getNextKey();
  if (orKey) {
    const res = await callOpenRouter(orKey, opts);
    if (res.ok && res.text) {
      orPool.reportSuccess(orKey);
      return { text: res.text, provider: "openrouter" };
    }
    orPool.reportFailure(orKey, { status: res.ok ? void 0 : res.status, message: res.ok ? "Empty response" : res.message });
  }
  throw new Error("All free LLM providers (Groq, Gemini, OpenRouter) failed or are in cooldown.");
}
async function generateStructuredJSON(opts) {
  const { text: text2 } = await generateCompletion(opts);
  const cleaned = text2.replace(/^```(?:json)?\s*|\s*```$/gi, "").trim();
  return JSON.parse(cleaned);
}

// server/services/beacon/aiExtract.ts
var SYSTEM_SINGLE = `You extract hackathon/buildathon listing data from a web page's text.
Respond with ONLY a single JSON object, no prose, no markdown fences, matching:
{
  "isHackathon": boolean,
  "title": string,
  "description": string,
  "org": string,
  "date": string,
  "mode": "Online" | "Offline" | "Hybrid",
  "place": string,
  "tags": string[],
  "difficulty": "Beginner" | "Intermediate" | "Advanced"
}`;
var SYSTEM_BATCH = `You extract hackathon/buildathon listings from a JSON array of search results.
Respond with ONLY a JSON array of the same length and order, each item matching:
{
  "url": string,
  "isHackathon": boolean,
  "title": string,
  "org": string,
  "date": string,
  "mode": "Online" | "Offline" | "Hybrid",
  "place": string,
  "tags": string[],
  "difficulty": "Beginner" | "Intermediate" | "Advanced"
}`;
function heuristicFallback(url, hint) {
  const text2 = `${hint.title || ""} ${hint.snippet || ""} ${url}`.toLowerCase();
  const isHackathon = /hackathon|buildathon|ideathon|devpost|devfolio|unstop|mlh/.test(text2);
  const mode = /in-person|offline|venue/.test(text2) ? "Offline" : /hybrid/.test(text2) ? "Hybrid" : "Online";
  const difficulty = /beginner|first-timer|student|campus/.test(text2) ? "Beginner" : /advanced|research|protocol|security/.test(text2) ? "Advanced" : "Intermediate";
  return {
    isHackathon,
    title: hint.title || "Hackathon Listing",
    description: hint.snippet || "",
    org: new URL(url).hostname.replace(/^www\./, ""),
    date: "See listing",
    mode,
    place: mode === "Online" ? "Online" : "See listing",
    tags: ["Hackathon"],
    difficulty
  };
}
async function extractHackathonFromUrl(url, hint = {}) {
  let pageText = "";
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "BeaconBot/1.0 (+hackathon aggregator)" },
      signal: AbortSignal.timeout(15e3)
    });
    const html = await res.text();
    pageText = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 5e3);
  } catch (err) {
    console.warn("[aiExtract] page fetch failed, using hint only:", err?.message || err);
  }
  const user = `URL: ${url}
Hint title: ${hint.title || "(none)"}
Hint snippet: ${hint.snippet || "(none)"}
Page text:
${pageText || "(unavailable)"}`;
  try {
    return await generateStructuredJSON({
      system: SYSTEM_SINGLE,
      user,
      maxTokens: 400
    });
  } catch (err) {
    console.warn("[aiExtract] LLM failed, using deterministic fallback:", err?.message || err);
    return heuristicFallback(url, hint);
  }
}
async function extractHackathonsBatch(candidates) {
  const results = [];
  const BATCH_SIZE = 6;
  for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
    const chunk = candidates.slice(i, i + BATCH_SIZE);
    const compact = chunk.map((c) => ({
      url: c.url,
      title: c.title || "",
      snippet: (c.content || "").slice(0, 400)
    }));
    try {
      const parsed = await generateStructuredJSON({
        system: SYSTEM_BATCH,
        user: JSON.stringify(compact),
        maxTokens: 1500
      });
      if (Array.isArray(parsed) && parsed.length > 0) {
        results.push(...parsed);
        continue;
      }
    } catch (err) {
      console.warn("[aiExtract] batch LLM failed, using deterministic fallback:", err?.message || err);
    }
    for (const c of chunk) {
      results.push({ url: c.url, ...heuristicFallback(c.url, { title: c.title, snippet: c.content }) });
    }
  }
  return results;
}

// server/services/beacon/scheduler.ts
import cron from "node-cron";

// server/services/beacon/devpost.ts
var ENDPOINT = "https://devpost.com/api/hackathons";
function guessMode(location) {
  if (!location) return "Online";
  if (/online/i.test(location)) return "Online";
  return "Hybrid";
}
async function fetchDevpost({ pages = 2, status = "open" } = {}) {
  const results = [];
  for (let page = 1; page <= pages; page++) {
    const url = `${ENDPOINT}?status[]=${status}&order_by=recently-added&page=${page}`;
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "BeaconBot/1.0 (+hackathon aggregator)" }
      });
      if (!res.ok) break;
      const data = await res.json();
      const list = data?.hackathons ?? [];
      if (list.length === 0) break;
      for (const h of list) {
        results.push({
          id: `devpost-${h.id}`,
          title: h.title,
          org: h.organization_name || "Devpost",
          source: "devpost",
          url: h.url,
          date: h.submission_period_dates || "Upcoming",
          mode: guessMode(h.displayed_location?.location),
          place: h.displayed_location?.location || "Online",
          tags: (h.themes || []).map((t2) => t2.name).slice(0, 4),
          addedAt: (/* @__PURE__ */ new Date()).toISOString()
        });
      }
    } catch (err) {
      console.error("[devpost] fetch failed:", err?.message || err);
      break;
    }
  }
  return results;
}

// server/services/beacon/directFeeds.ts
var DEFAULT_RSS_FEEDS = [
  "https://www.reddit.com/r/hackathons/.rss"
];
function decodeXml(str) {
  return str.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
}
function parseRssOrAtom(xml, feedUrl) {
  const items = [];
  const entryRegex = /<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi;
  let match;
  while ((match = entryRegex.exec(xml)) !== null && items.length < 10) {
    const block = match[1];
    const titleMatch = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i) || block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i);
    const title = titleMatch ? decodeXml(titleMatch[1]) : "";
    const rawLink = linkMatch ? decodeXml(linkMatch[1]) : "";
    if (!title || !rawLink || !/^https?:\/\//.test(rawLink)) continue;
    const norm = normalizeUrl(rawLink);
    if (hasUrl(norm)) continue;
    items.push({
      id: `rss-${Buffer.from(norm).toString("base64").slice(0, 16)}`,
      title,
      org: new URL(feedUrl).hostname.replace(/^www\./, ""),
      source: "rss",
      url: norm,
      date: "Upcoming",
      mode: "Online",
      place: "Online",
      tags: ["Community", "RSS"],
      difficulty: "Intermediate",
      addedAt: (/* @__PURE__ */ new Date()).toISOString()
    });
  }
  return items;
}
async function fetchDirectAndRssFeeds() {
  const customFeeds = (process.env.HACKATHON_RSS_URLS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const feeds = Array.from(/* @__PURE__ */ new Set([...DEFAULT_RSS_FEEDS, ...customFeeds]));
  const [devpostItems, ...rssBatches] = await Promise.all([
    fetchDevpost().catch((e) => {
      console.error("[directFeeds] devpost failed:", e?.message || e);
      return [];
    }),
    ...feeds.map(async (feedUrl) => {
      try {
        const res = await fetch(feedUrl, {
          headers: { "User-Agent": "BeaconBot/1.0 (+hackathon aggregator)" },
          signal: AbortSignal.timeout(15e3)
        });
        if (!res.ok) return [];
        const text2 = await res.text();
        return parseRssOrAtom(text2, feedUrl);
      } catch (err) {
        console.warn("[directFeeds] RSS fetch failed:", feedUrl, err?.message || err);
        return [];
      }
    })
  ]);
  const dedupedDevpost = devpostItems.filter((item) => !hasUrl(item.url));
  return [...dedupedDevpost, ...rssBatches.flat()];
}

// server/services/beacon/tavilySearch.ts
var TAVILY_ENDPOINT = "https://api.tavily.com/search";
var QUERIES = [
  "hackathon 2026 registration open",
  "AI buildathon apply online devfolio unstop mlh",
  "global hackathon competition 2026 linkedin"
];
async function searchTavilyWithFailover(query, maxResults = 4) {
  const pool = getTavilyPool();
  const maxAttempts = Math.max(1, pool.getHealth().total);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const apiKey = pool.getNextKey();
    if (!apiKey) {
      throw new Error("No healthy Tavily API keys available.");
    }
    try {
      const res = await fetch(TAVILY_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15e3),
        body: JSON.stringify({
          api_key: apiKey,
          query,
          search_depth: "advanced",
          max_results: maxResults,
          include_answer: false
        })
      });
      if (!res.ok) {
        const text2 = await res.text().catch(() => "");
        pool.reportFailure(apiKey, { status: res.status, message: text2 || `HTTP ${res.status}` });
        continue;
      }
      const data = await res.json();
      pool.reportSuccess(apiKey);
      return Array.isArray(data?.results) ? data.results : [];
    } catch (err) {
      pool.reportFailure(apiKey, { message: err?.message || "Tavily request failed" });
    }
  }
  return [];
}
async function fetchViaTavily({ maxPerQuery = 4 } = {}) {
  const seenInRun = /* @__PURE__ */ new Set();
  const candidates = [];
  for (const q of QUERIES) {
    try {
      const hits = await searchTavilyWithFailover(q, maxPerQuery);
      for (const hit of hits) {
        if (!hit.url) continue;
        const norm = normalizeUrl(hit.url);
        if (seenInRun.has(norm) || hasUrl(norm)) {
          continue;
        }
        seenInRun.add(norm);
        candidates.push({ ...hit, url: norm });
      }
    } catch (err) {
      console.error("[tavily] query failed:", q, err?.message || err);
    }
  }
  if (candidates.length === 0) return [];
  const extractedList = await extractHackathonsBatch(candidates);
  const byUrl = new Map(extractedList.map((e) => [e.url, e]));
  return candidates.map((hit) => {
    const extracted = byUrl.get(hit.url);
    if (!extracted?.isHackathon) return null;
    return {
      ...extracted,
      id: `tavily-${Buffer.from(hit.url).toString("base64").slice(0, 16)}`,
      source: "tavily",
      url: hit.url,
      title: extracted.title || hit.title,
      org: extracted.org || "Web Discovery",
      addedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
  }).filter((x) => x !== null);
}

// server/services/beacon/classify.ts
var SYSTEM = `Classify each hackathon's typical participant skill level as exactly one of
"Beginner", "Intermediate", or "Advanced" \u2014 based only on its title, tags, and organizer.
Respond with ONLY a JSON array, same order and length as the input, like:
[{"id":"...","difficulty":"Beginner"}]`;
function heuristicDifficulty(item) {
  const text2 = `${item.title} ${(item.tags || []).join(" ")} ${item.org}`.toLowerCase();
  if (/beginner|first-timer|student|campus|no experience/.test(text2)) return "Beginner";
  if (/advanced|research|protocol|systems|security|invite-only/.test(text2)) return "Advanced";
  return "Intermediate";
}
async function classifyDifficulty(items) {
  const todo = items.filter((i) => !i.difficulty);
  if (todo.length === 0) return items;
  try {
    const compact = todo.slice(0, 20).map((i) => ({
      id: i.id,
      title: i.title,
      tags: i.tags,
      org: i.org
    }));
    const parsed = await generateStructuredJSON({
      system: SYSTEM,
      user: JSON.stringify(compact),
      maxTokens: 1e3
    });
    const byId = new Map(parsed.map((r) => [r.id, r.difficulty]));
    return items.map((i) => ({
      ...i,
      difficulty: i.difficulty || byId.get(i.id) || heuristicDifficulty(i)
    }));
  } catch (err) {
    console.warn("[classify] LLM failed, using heuristic fallback:", err?.message || err);
    return items.map((i) => ({ ...i, difficulty: i.difficulty || heuristicDifficulty(i) }));
  }
}

// server/services/beacon/scheduler.ts
var activeRun = null;
var lastSyncAt = null;
function getLastSyncAt() {
  return lastSyncAt;
}
async function runIngestion() {
  if (activeRun) {
    console.log("[ingest] refresh already in progress, joining active run");
    return activeRun;
  }
  activeRun = (async () => {
    console.log("[ingest] starting 6h refresh:", (/* @__PURE__ */ new Date()).toISOString());
    let [direct, tavily] = await Promise.all([
      fetchDirectAndRssFeeds().catch((e) => {
        console.error("[ingest] direct/RSS failed", e);
        return [];
      }),
      fetchViaTavily().catch((e) => {
        console.error("[ingest] tavily failed", e);
        return [];
      })
    ]);
    direct = await classifyDifficulty(direct);
    const all = [...direct, ...tavily];
    await upsertMany(all);
    lastSyncAt = (/* @__PURE__ */ new Date()).toISOString();
    console.log(
      `[ingest] merged ${all.length} new items (direct/RSS: ${direct.length}, tavily: ${tavily.length})`
    );
    return all.length;
  })();
  try {
    return await activeRun;
  } finally {
    activeRun = null;
  }
}
function startScheduler(cronExpr = "0 */6 * * *") {
  runIngestion();
  cron.schedule(cronExpr, runIngestion);
  console.log("[ingest] scheduler active (every 6h):", cronExpr);
}

// server/services/aiJudge.ts
import { readFileSync, existsSync as existsSync2 } from "fs";
import path2 from "path";
var GUIDANCE_PATH = path2.resolve(process.cwd(), "server", "data", "guidance.md");
function loadCompactGuidance() {
  if (!existsSync2(GUIDANCE_PATH)) {
    return "Score hackathon projects on Innovation (25%), Technical Execution (25%), Impact (25%), and Completeness/Pitch (25%).";
  }
  try {
    return readFileSync(GUIDANCE_PATH, "utf-8").slice(0, 2e3);
  } catch {
    return "Score hackathon projects on Innovation, Technical Execution, Impact, and Completeness.";
  }
}
async function judgeProject(description, githubUrl, skillLevel = "Intermediate") {
  if (!description || !description.trim()) {
    throw new Error("Project description is required.");
  }
  const guidance = loadCompactGuidance();
  const system = `You are Beacon's AI Hackathon Judge. Evaluate the project concisely using this rubric:
${guidance}

Respond with ONLY JSON: {"score": number (0-100), "strengths": string[], "improvements": string[], "recommendedTracks": string[], "summary": string}`;
  const user = `Skill Level: ${skillLevel}
GitHub: ${githubUrl || "Not provided"}
Project:
${description.slice(0, 2500)}`;
  try {
    return await generateStructuredJSON({ system, user, maxTokens: 700 });
  } catch {
    const { text: text2 } = await generateCompletion({
      system: "You are Beacon's AI Hackathon Judge. Give a concise score (0-100), 2 strengths, and 2 improvements.",
      user,
      maxTokens: 500
    });
    return { score: 75, strengths: [], improvements: [], recommendedTracks: [], summary: text2 };
  }
}
async function judgeProjectChat(messages, skillLevel = "Intermediate") {
  const last = messages[messages.length - 1]?.content || "";
  const { text: text2 } = await generateCompletion({
    system: `You are Beacon's AI Hackathon Mentor. Tailor advice to a ${skillLevel} builder. Be concise and actionable.`,
    user: last,
    maxTokens: 600
  });
  return [{ type: "content_block_delta", delta: { type: "text_delta", text: text2 } }];
}

// server/services/beacon/routes.ts
function requireHealthyPools(_req, res, next) {
  const state = getSystemMaintenanceState();
  if (state.maintenance) {
    return res.status(500).json({
      status: 500,
      maintenance: true,
      failedService: state.failedService,
      reason: state.reason
    });
  }
  next();
}
async function registerBeaconRoutes(app2, opts = {}) {
  await loadStore();
  app2.get("/api/health", (_req, res) => {
    const state = getSystemMaintenanceState();
    const payload = {
      status: state.maintenance ? 500 : 200,
      ok: !state.maintenance,
      maintenance: state.maintenance,
      failedService: state.failedService,
      reason: state.reason,
      tavily: state.tavily,
      llm: state.llm,
      lastSyncAt: getLastSyncAt(),
      ...stats()
    };
    return res.status(state.maintenance ? 500 : 200).json(payload);
  });
  app2.get("/api/hackathons", requireHealthyPools, (req, res) => {
    const { source, mode, difficulty } = req.query;
    res.json({ items: getAll({ source, mode, difficulty }) });
  });
  app2.post("/api/judge", requireHealthyPools, async (req, res) => {
    const { description, githubUrl, skillLevel } = req.body || {};
    try {
      const review = await judgeProject(description, githubUrl, skillLevel);
      res.json({ ok: true, review });
    } catch (err) {
      res.status(400).json({ ok: false, error: err?.message || "Judge failed" });
    }
  });
  app2.post("/api/refresh", requireHealthyPools, async (_req, res) => {
    try {
      const count = await runIngestion();
      res.json({ ok: true, ingested: count, lastSyncAt: getLastSyncAt() });
    } catch (err) {
      res.status(500).json({ ok: false, error: err?.message || "Refresh failed" });
    }
  });
  app2.post("/api/submit", requireHealthyPools, async (req, res) => {
    const { url, postedBy } = req.body || {};
    if (!url || !/^https?:\/\//.test(url)) {
      return res.status(400).json({ ok: false, error: "Provide a valid http(s) URL." });
    }
    try {
      const extracted = await extractHackathonFromUrl(url);
      if (!extracted.isHackathon) {
        return res.status(422).json({ ok: false, error: "That link doesn't look like a hackathon/buildathon listing." });
      }
      const item = {
        id: `community-${Date.now()}`,
        source: "community",
        url,
        title: extracted.title || "Community Hackathon",
        org: extracted.org || (postedBy ? `Posted by ${postedBy}` : "Community submission"),
        addedAt: (/* @__PURE__ */ new Date()).toISOString(),
        ...extracted
      };
      await upsertOne(item);
      res.json({ ok: true, item });
    } catch (err) {
      res.status(500).json({ ok: false, error: err?.message || "Submit failed" });
    }
  });
  if (!opts.skipScheduler) {
    startScheduler(process.env.REFRESH_CRON || "0 */6 * * *");
  }
}

// server/_core/systemRouter.ts
import { z } from "zod";

// server/_core/notification.ts
import { TRPCError } from "@trpc/server";
var TITLE_MAX_LENGTH = 1200;
var CONTENT_MAX_LENGTH = 2e4;
var trimValue = (value) => value.trim();
var isNonEmptyString2 = (value) => typeof value === "string" && value.trim().length > 0;
var buildEndpointUrl = (baseUrl) => {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return new URL(
    "webdevtoken.v1.WebDevService/SendNotification",
    normalizedBase
  ).toString();
};
var validatePayload = (input) => {
  if (!isNonEmptyString2(input.title)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification title is required."
    });
  }
  if (!isNonEmptyString2(input.content)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification content is required."
    });
  }
  const title = trimValue(input.title);
  const content = trimValue(input.content);
  if (title.length > TITLE_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification title must be at most ${TITLE_MAX_LENGTH} characters.`
    });
  }
  if (content.length > CONTENT_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification content must be at most ${CONTENT_MAX_LENGTH} characters.`
    });
  }
  return { title, content };
};
async function notifyOwner(payload) {
  const { title, content } = validatePayload(payload);
  if (!ENV.forgeApiUrl) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service URL is not configured."
    });
  }
  if (!ENV.forgeApiKey) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service API key is not configured."
    });
  }
  const endpoint = buildEndpointUrl(ENV.forgeApiUrl);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${ENV.forgeApiKey}`,
        "content-type": "application/json",
        "connect-protocol-version": "1"
      },
      body: JSON.stringify({ title, content })
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.warn(
        `[Notification] Failed to notify owner (${response.status} ${response.statusText})${detail ? `: ${detail}` : ""}`
      );
      return false;
    }
    return true;
  } catch (error) {
    console.warn("[Notification] Error calling notification service:", error);
    return false;
  }
}

// server/_core/trpc.ts
import { initTRPC, TRPCError as TRPCError2 } from "@trpc/server";
import superjson from "superjson";
var t = initTRPC.context().create({
  transformer: superjson
});
var router = t.router;
var publicProcedure = t.procedure;
var requireUser = t.middleware(async (opts) => {
  const { ctx, next } = opts;
  if (!ctx.user) {
    throw new TRPCError2({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }
  return next({
    ctx: {
      ...ctx,
      user: ctx.user
    }
  });
});
var protectedProcedure = t.procedure.use(requireUser);
var adminProcedure = t.procedure.use(
  t.middleware(async (opts) => {
    const { ctx, next } = opts;
    if (!ctx.user || ctx.user.role !== "admin") {
      throw new TRPCError2({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }
    return next({
      ctx: {
        ...ctx,
        user: ctx.user
      }
    });
  })
);

// server/_core/systemRouter.ts
var systemRouter = router({
  health: publicProcedure.input(
    z.object({
      timestamp: z.number().min(0, "timestamp cannot be negative")
    })
  ).query(() => ({
    ok: true
  })),
  notifyOwner: adminProcedure.input(
    z.object({
      title: z.string().min(1, "title is required"),
      content: z.string().min(1, "content is required")
    })
  ).mutation(async ({ input }) => {
    const delivered = await notifyOwner(input);
    return {
      success: delivered
    };
  })
});

// server/routers.ts
import { z as z2 } from "zod";

// server/services/ingestion.ts
var SAMPLE_HACKATHONS = [
  {
    id: 1,
    title: "Global AI Agents Hackathon",
    organizer: "Devpost",
    source: "devpost",
    url: "https://devpost.com/hackathons",
    deadline: "Rolling",
    mode: "Online",
    location: "Remote",
    tags: ["AI", "Agents", "LLM"],
    difficulty: "Intermediate",
    approved: true
  }
];
async function extractHackathonFromURL(url) {
  return extractHackathonFromUrl(url);
}

// server/routers.ts
var appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true
      };
    })
  }),
  // ============ HACKATHON QUERIES ============
  hackathons: router({
    list: publicProcedure.input(
      z2.object({
        source: z2.string().optional(),
        mode: z2.string().optional(),
        difficulty: z2.string().optional(),
        search: z2.string().optional(),
        limit: z2.number().default(20),
        offset: z2.number().default(0)
      })
    ).query(async ({ input }) => {
      try {
        const results = await getHackathons(input);
        return results || SAMPLE_HACKATHONS.slice(0, input.limit);
      } catch (error) {
        console.error("[API] Error fetching hackathons:", error);
        return SAMPLE_HACKATHONS.slice(0, input.limit);
      }
    }),
    byId: publicProcedure.input(z2.object({ id: z2.number() })).query(async ({ input }) => {
      const hackathon = await getHackathonById(input.id);
      return hackathon;
    })
  }),
  // ============ SUBMISSIONS ============
  submissions: router({
    create: protectedProcedure.input(
      z2.object({
        url: z2.string().url(),
        title: z2.string().optional(),
        description: z2.string().optional()
      })
    ).mutation(async ({ input, ctx }) => {
      try {
        const extracted = await extractHackathonFromURL(input.url);
        const submissionId = await createSubmission({
          userId: ctx.user.id,
          url: input.url,
          title: input.title || extracted?.title,
          description: input.description || extracted?.description,
          source: new URL(input.url).hostname,
          extractedData: extracted
        });
        return { success: !!submissionId, submissionId };
      } catch (error) {
        console.error("[API] Error creating submission:", error);
        throw new Error("Failed to create submission");
      }
    }),
    pending: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user?.role !== "admin") {
        throw new Error("Unauthorized");
      }
      return await getPendingSubmissions();
    }),
    approve: protectedProcedure.input(z2.object({ id: z2.number() })).mutation(async ({ input, ctx }) => {
      if (ctx.user?.role !== "admin") {
        throw new Error("Unauthorized");
      }
      const success = await approveSubmission(input.id);
      if (success) {
        await logAdminAction(ctx.user.id, "approve_submission", input.id, "submission");
      }
      return { success };
    }),
    reject: protectedProcedure.input(z2.object({ id: z2.number(), reason: z2.string() })).mutation(async ({ input, ctx }) => {
      if (ctx.user?.role !== "admin") {
        throw new Error("Unauthorized");
      }
      const success = await rejectSubmission(input.id, input.reason);
      if (success) {
        await logAdminAction(ctx.user.id, "reject_submission", input.id, "submission", { reason: input.reason });
      }
      return { success };
    })
  }),
  // ============ FAVORITES ============
  favorites: router({
    add: protectedProcedure.input(z2.object({ hackathonId: z2.number() })).mutation(async ({ input, ctx }) => {
      const success = await addFavorite(ctx.user.id, input.hackathonId);
      return { success };
    }),
    remove: protectedProcedure.input(z2.object({ hackathonId: z2.number() })).mutation(async ({ input, ctx }) => {
      const success = await removeFavorite(ctx.user.id, input.hackathonId);
      return { success };
    }),
    check: protectedProcedure.input(z2.object({ hackathonId: z2.number() })).query(async ({ input, ctx }) => {
      const isFav = await isFavorited(ctx.user.id, input.hackathonId);
      return { isFavorited: isFav };
    }),
    list: protectedProcedure.query(async ({ ctx }) => {
      return await getUserFavorites(ctx.user.id);
    })
  }),
  // ============ AI JUDGE ============
  judge: router({
    evaluate: publicProcedure.input(
      z2.object({
        description: z2.string(),
        githubUrl: z2.string().url().optional(),
        skillLevel: z2.enum(["beginner", "intermediate", "advanced"]).default("intermediate")
      })
    ).mutation(async ({ input }) => {
      try {
        const feedback = await judgeProject(input.description, input.githubUrl, input.skillLevel);
        return feedback;
      } catch (error) {
        console.error("[API] Error judging project:", error);
        throw new Error("Failed to evaluate project");
      }
    }),
    chat: publicProcedure.input(
      z2.object({
        messages: z2.array(
          z2.object({
            role: z2.enum(["user", "assistant"]),
            content: z2.string()
          })
        ),
        skillLevel: z2.enum(["beginner", "intermediate", "advanced"]).default("intermediate")
      })
    ).mutation(async ({ input }) => {
      try {
        const stream = await judgeProjectChat(input.messages, input.skillLevel);
        let fullResponse = "";
        for await (const chunk of stream) {
          if (chunk.type === "content_block_delta" && chunk.delta.type === "text_delta") {
            fullResponse += chunk.delta.text;
          }
        }
        return { message: fullResponse };
      } catch (error) {
        console.error("[API] Error in judge chat:", error);
        throw new Error("Failed to process chat message");
      }
    })
  }),
  // ============ DEMO DATA ============
  demo: router({
    hackathons: publicProcedure.query(() => {
      return SAMPLE_HACKATHONS;
    })
  })
});

// server/_core/context.ts
async function createContext(opts) {
  let user = null;
  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch (error) {
    user = null;
  }
  return {
    req: opts.req,
    res: opts.res,
    user
  };
}

// server/_core/vercel.ts
var app = express();
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));
var initialized = false;
async function ensureInit() {
  if (initialized) return;
  initialized = true;
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  await registerBeaconRoutes(app, { skipScheduler: true });
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext
    })
  );
}
async function handler(req, res) {
  await ensureInit();
  return app(req, res);
}
export {
  handler as default
};
