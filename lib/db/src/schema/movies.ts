import { pgTable, serial, text, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { accountsTable } from "./accounts";

export const moviesTable = pgTable("movies", {
  id: serial("id").primaryKey(),
  accountId: integer("account_id")
    .notNull()
    .references(() => accountsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  category: text("category"),
  posterUrl: text("poster_url"),
  streamUrl: text("stream_url"),          // nullable — manually added movies may omit URL
  description: text("description"),
  releaseDate: text("release_date"),
  durationSeconds: integer("duration_seconds"),
  manuallyAdded: boolean("manually_added").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const seriesTable = pgTable("series", {
  id: serial("id").primaryKey(),
  accountId: integer("account_id")
    .notNull()
    .references(() => accountsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  category: text("category"),
  posterUrl: text("poster_url"),
  streamUrl: text("stream_url"),          // nullable — direct URL (YouTube, MP4, HLS, etc.)
  description: text("description"),
  releaseDate: text("release_date"),
  manuallyAdded: boolean("manually_added").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const seasonsTable = pgTable("seasons", {
  id: serial("id").primaryKey(),
  seriesId: integer("series_id")
    .notNull()
    .references(() => seriesTable.id, { onDelete: "cascade" }),
  seasonNum: integer("season_num").notNull(),
  name: text("name"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const episodesTable = pgTable("episodes", {
  id: serial("id").primaryKey(),
  seasonId: integer("season_id")
    .notNull()
    .references(() => seasonsTable.id, { onDelete: "cascade" }),
  episodeNum: integer("episode_num").notNull(),
  name: text("name"),
  streamUrl: text("stream_url").notNull(),
  durationSeconds: integer("duration_seconds"),
  airDate: text("air_date"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const settingsTable = pgTable("settings", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
});

export const categoriesTable = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull().default("all"), // "channel" | "movie" | "series" | "all"
  color: text("color"),
  isDefault: integer("is_default").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Movie = typeof moviesTable.$inferSelect;
export type Category = typeof categoriesTable.$inferSelect;
export type Series = typeof seriesTable.$inferSelect;
export type Season = typeof seasonsTable.$inferSelect;
export type Episode = typeof episodesTable.$inferSelect;
export type Setting = typeof settingsTable.$inferSelect;
