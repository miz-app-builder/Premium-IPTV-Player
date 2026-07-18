import { pgTable, serial, text, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { accountsTable } from "./accounts";

export const channelsTable = pgTable("channels", {
  id: serial("id").primaryKey(),
  accountId: integer("account_id")
    .notNull()
    .references(() => accountsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  groupTitle: text("group_title"),
  logoUrl: text("logo_url"),
  streamUrl: text("stream_url").notNull(),
  manuallyAdded: boolean("manually_added").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const favoritesTable = pgTable("favorites", {
  id: serial("id").primaryKey(),
  itemType: text("item_type").notNull(), // channel | movie | series
  itemId: integer("item_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const watchProgressTable = pgTable("watch_progress", {
  id: serial("id").primaryKey(),
  itemType: text("item_type").notNull(), // channel | movie | episode
  itemId: integer("item_id").notNull(),
  positionSeconds: integer("position_seconds").notNull().default(0),
  durationSeconds: integer("duration_seconds"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type Channel = typeof channelsTable.$inferSelect;
export type Favorite = typeof favoritesTable.$inferSelect;
export type WatchProgress = typeof watchProgressTable.$inferSelect;
