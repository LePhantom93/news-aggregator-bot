import { int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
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
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Favorites table - stores user's saved articles
 */
export const favorites = mysqlTable('favorites', {
  id: int('id').autoincrement().primaryKey(),
  telegramUserId: varchar('telegramUserId', { length: 64 }).notNull(),
  articleTitle: text('articleTitle').notNull(),
  articleLink: varchar('articleLink', { length: 500 }).notNull(),
  articleSource: varchar('articleSource', { length: 100 }).notNull(),
  articleSummary: text('articleSummary'),
  savedAt: timestamp('savedAt').defaultNow().notNull(),
  createdAt: timestamp('createdAt').defaultNow().notNull(),
});

export type Favorite = typeof favorites.$inferSelect;
export type InsertFavorite = typeof favorites.$inferInsert;

/**
 * Search history table - stores user search queries
 */
export const searchHistory = mysqlTable('searchHistory', {
  id: int('id').autoincrement().primaryKey(),
  telegramUserId: varchar('telegramUserId', { length: 64 }).notNull(),
  query: varchar('query', { length: 255 }).notNull(),
  resultsCount: int('resultsCount').default(0),
  searchedAt: timestamp('searchedAt').defaultNow().notNull(),
});

export type SearchHistory = typeof searchHistory.$inferSelect;
export type InsertSearchHistory = typeof searchHistory.$inferInsert;

/**
 * Article cache table - stores fetched articles for quick access
 */
export const articleCache = mysqlTable('articleCache', {
  id: int('id').autoincrement().primaryKey(),
  source: varchar('source', { length: 100 }).notNull(),
  title: text('title').notNull(),
  link: varchar('link', { length: 500 }).notNull(),
  summary: text('summary'),
  content: text('content'),
  publishedAt: timestamp('publishedAt'),
  cachedAt: timestamp('cachedAt').defaultNow().notNull(),
});

export type ArticleCache = typeof articleCache.$inferSelect;
export type InsertArticleCache = typeof articleCache.$inferInsert;