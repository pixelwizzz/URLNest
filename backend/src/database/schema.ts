/**
 * PostgreSQL schema definitions managed by Drizzle ORM.
 * Covers auth (`users`, `sessions`), links (`urls`), analytics (`click_events`,
 * `daily_analytics`, `daily_dimension_analytics`, `daily_visitors`), and `app_settings`.
 */

import { desc, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  customType,
  date,
  index,
  integer,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/** Custom Drizzle column type mapping PostgreSQL `bytea` directly to Node Buffer. */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

/** Single-administrator table enforced by the unique `singleton = true` invariant. */
export const users = pgTable(
  "users",
  {
    id: bigint("id", { mode: "bigint" }).primaryKey().generatedAlwaysAsIdentity(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    singleton: boolean("singleton").notNull().default(true).unique(),
  },
  (table) => [check("users_singleton_true_check", sql`${table.singleton} = true`)],
);

/** Stateful session table storing SHA-256 hashes of opaque session tokens. */
export const sessions = pgTable(
  "sessions",
  {
    tokenHash: bytea("token_hash").primaryKey(),
    userId: bigint("user_id", { mode: "bigint" })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    csrfToken: text("csrf_token").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [index("sessions_expires_at_idx").on(table.expiresAt)],
);

/** Sequence starting at 100000 so generated Base62 codes are at least 3 characters. */
export const urlsIdSeq = pgSequence("urls_id_seq", {
  startWith: 100000,
  increment: 1,
});

/** Managed short URLs table with soft deletion and trigram search support. */
export const urls = pgTable(
  "urls",
  {
    id: bigint("id", { mode: "bigint" })
      .primaryKey()
      .default(sql`nextval('urls_id_seq')`),
    shortCode: varchar("short_code", { length: 32 }).notNull().unique(),
    originalUrl: text("original_url").notNull(),
    userId: bigint("user_id", { mode: "bigint" })
      .notNull()
      .references(() => users.id),
    isCustom: boolean("is_custom").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    check("urls_original_url_length_check", sql`char_length(${table.originalUrl}) <= 2048`),
    index("urls_active_created_idx")
      .on(desc(table.createdAt), desc(table.id))
      .where(sql`${table.deletedAt} is null`),
    index("urls_short_code_trgm_idx").using("gin", table.shortCode.op("gin_trgm_ops")),
    index("urls_original_url_trgm_idx").using("gin", table.originalUrl.op("gin_trgm_ops")),
  ],
);

/** Raw click events table; `event_id` uniqueness provides idempotent processing. */
export const clickEvents = pgTable(
  "click_events",
  {
    id: bigint("id", { mode: "bigint" }).primaryKey().generatedAlwaysAsIdentity(),
    eventId: uuid("event_id").notNull().unique(),
    urlId: bigint("url_id", { mode: "bigint" })
      .notNull()
      .references(() => urls.id),
    clickedAt: timestamp("clicked_at", { withTimezone: true, mode: "date" }).notNull(),
    country: char("country", { length: 2 }),
    browser: varchar("browser", { length: 64 }).notNull(),
    device: text("device").notNull(),
    referrerHost: varchar("referrer_host", { length: 255 }),
    visitorHash: bytea("visitor_hash"),
    isBot: boolean("is_bot").notNull().default(false),
  },
  (table) => [
    check(
      "click_events_device_check",
      sql`${table.device} in ('desktop', 'mobile', 'tablet', 'other')`,
    ),
    index("click_events_url_clicked_at_idx").on(table.urlId, desc(table.clickedAt)),
    index("click_events_clicked_at_idx").on(table.clickedAt),
  ],
);

/** Per-URL UTC daily non-bot click rollups retained permanently. */
export const dailyAnalytics = pgTable(
  "daily_analytics",
  {
    urlId: bigint("url_id", { mode: "bigint" })
      .notNull()
      .references(() => urls.id),
    date: date("date", { mode: "string" }).notNull(),
    totalClicks: bigint("total_clicks", { mode: "number" }).notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.urlId, table.date] }),
    index("daily_analytics_date_idx").on(table.date),
  ],
);

/** Per-URL UTC daily breakdown counts across country, device, browser, and referrer. */
export const dailyDimensionAnalytics = pgTable(
  "daily_dimension_analytics",
  {
    urlId: bigint("url_id", { mode: "bigint" })
      .notNull()
      .references(() => urls.id),
    date: date("date", { mode: "string" }).notNull(),
    dimension: text("dimension").notNull(),
    value: varchar("value", { length: 255 }).notNull(),
    clicks: bigint("clicks", { mode: "number" }).notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.urlId, table.date, table.dimension, table.value] }),
    check(
      "daily_dimension_analytics_dimension_check",
      sql`${table.dimension} in ('country', 'device', 'browser', 'referrer')`,
    ),
    index("daily_dimension_analytics_dim_date_idx").on(table.dimension, table.date),
  ],
);

/** Daily unique visitor hash sightings retained within `visitor_retention_days`. */
export const dailyVisitors = pgTable(
  "daily_visitors",
  {
    urlId: bigint("url_id", { mode: "bigint" })
      .notNull()
      .references(() => urls.id),
    date: date("date", { mode: "string" }).notNull(),
    visitorHash: bytea("visitor_hash").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.urlId, table.date, table.visitorHash] }),
    index("daily_visitors_date_hash_idx").on(table.date, table.visitorHash),
  ],
);

/** Singleton application retention settings row. */
export const appSettings = pgTable(
  "app_settings",
  {
    id: boolean("id").primaryKey().default(true),
    rawRetentionDays: integer("raw_retention_days").notNull().default(90),
    visitorRetentionDays: integer("visitor_retention_days").notNull().default(90),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    check("app_settings_singleton_check", sql`${table.id} = true`),
    check("app_settings_raw_retention_check", sql`${table.rawRetentionDays} between 1 and 3650`),
    check(
      "app_settings_visitor_retention_check",
      sql`${table.visitorRetentionDays} between 1 and 3650`,
    ),
  ],
);

/** Row type selected from `users`. */
export type UserRow = typeof users.$inferSelect;

/** Row type selected from `sessions`. */
export type SessionRow = typeof sessions.$inferSelect;

/** Row type selected from `urls`. */
export type UrlRow = typeof urls.$inferSelect;

/** Row type selected from `app_settings`. */
export type AppSettingsRow = typeof appSettings.$inferSelect;
