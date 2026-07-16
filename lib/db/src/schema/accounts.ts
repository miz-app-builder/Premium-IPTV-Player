import { pgTable, serial, text, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const accountsTable = pgTable("accounts", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull(), // m3u_url | xtream | local
  url: text("url"),
  serverUrl: text("server_url"),
  username: text("username"),
  password: text("password"),
  lastSyncedAt: timestamp("last_synced_at"),
  channelCount: integer("channel_count").notNull().default(0),
  movieCount: integer("movie_count").notNull().default(0),
  seriesCount: integer("series_count").notNull().default(0),
  isLocked: boolean("is_locked").notNull().default(false),
  isHidden: boolean("is_hidden").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertAccountSchema = createInsertSchema(accountsTable).omit({
  id: true,
  createdAt: true,
  lastSyncedAt: true,
  channelCount: true,
  movieCount: true,
  seriesCount: true,
});

export type InsertAccount = z.infer<typeof insertAccountSchema>;
export type Account = typeof accountsTable.$inferSelect;
