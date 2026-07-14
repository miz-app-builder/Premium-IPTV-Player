import { Router } from "express";
import { db } from "@workspace/db";
import {
  favoritesTable,
  channelsTable,
  moviesTable,
  seriesTable,
  seasonsTable,
} from "@workspace/db";
import { eq, and, inArray, sql } from "drizzle-orm";
import {
  ListFavoritesQueryParams,
  AddFavoriteBody,
  RemoveFavoriteParams,
} from "@workspace/api-zod";

const router = Router();

// GET /favorites
router.get("/favorites", async (req, res) => {
  const parsed = ListFavoritesQueryParams.safeParse({ itemType: req.query.itemType });
  const conditions = [];
  if (parsed.success && parsed.data.itemType) {
    conditions.push(eq(favoritesTable.itemType, parsed.data.itemType));
  }
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const favorites = await db.select().from(favoritesTable).where(where);

  const channelIds = favorites.filter((f) => f.itemType === "channel").map((f) => f.itemId);
  const movieIds = favorites.filter((f) => f.itemType === "movie").map((f) => f.itemId);
  const seriesIds = favorites.filter((f) => f.itemType === "series").map((f) => f.itemId);

  const [channels, movies, series, seasonCounts] = await Promise.all([
    channelIds.length > 0
      ? db.select().from(channelsTable).where(inArray(channelsTable.id, channelIds))
      : Promise.resolve([]),
    movieIds.length > 0
      ? db.select().from(moviesTable).where(inArray(moviesTable.id, movieIds))
      : Promise.resolve([]),
    seriesIds.length > 0
      ? db.select().from(seriesTable).where(inArray(seriesTable.id, seriesIds))
      : Promise.resolve([]),
    seriesIds.length > 0
      ? db.select({ seriesId: seasonsTable.seriesId, count: sql<number>`count(*)` })
          .from(seasonsTable)
          .where(inArray(seasonsTable.seriesId, seriesIds))
          .groupBy(seasonsTable.seriesId)
      : Promise.resolve([]),
  ]);

  const channelMap = new Map(channels.map((c) => [c.id, c]));
  const movieMap = new Map(movies.map((m) => [m.id, m]));
  const seriesMap = new Map(series.map((s) => [s.id, s]));
  const seasonCountMap = new Map(seasonCounts.map((s) => [s.seriesId, Number(s.count)]));

  res.json(
    favorites.map((f) => {
      const ch = f.itemType === "channel" ? channelMap.get(f.itemId) : undefined;
      const mv = f.itemType === "movie" ? movieMap.get(f.itemId) : undefined;
      const sr = f.itemType === "series" ? seriesMap.get(f.itemId) : undefined;

      return {
        id: f.id,
        itemType: f.itemType,
        itemId: f.itemId,
        createdAt: f.createdAt.toISOString(),
        channel: ch
          ? {
              id: ch.id,
              accountId: ch.accountId,
              name: ch.name,
              groupTitle: ch.groupTitle,
              logoUrl: ch.logoUrl,
              streamUrl: ch.streamUrl,
              isFavorite: true,
              lastWatchedAt: null,
            }
          : undefined,
        movie: mv
          ? {
              id: mv.id,
              accountId: mv.accountId,
              name: mv.name,
              category: mv.category,
              posterUrl: mv.posterUrl,
              streamUrl: mv.streamUrl,
              description: mv.description,
              releaseDate: mv.releaseDate,
              durationSeconds: mv.durationSeconds,
              isFavorite: true,
              progressSeconds: null,
              lastWatchedAt: null,
            }
          : undefined,
        series: sr
          ? {
              id: sr.id,
              accountId: sr.accountId,
              name: sr.name,
              category: sr.category,
              posterUrl: sr.posterUrl,
              description: sr.description,
              isFavorite: true,
              seasonCount: seasonCountMap.get(sr.id) ?? 0,
            }
          : undefined,
      };
    })
  );
});

// POST /favorites
router.post("/favorites", async (req, res) => {
  const parsed = AddFavoriteBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }
  const { itemType, itemId } = parsed.data;

  // Upsert: remove existing, then add
  await db
    .delete(favoritesTable)
    .where(and(eq(favoritesTable.itemType, itemType), eq(favoritesTable.itemId, itemId)));

  const [fav] = await db
    .insert(favoritesTable)
    .values({ itemType, itemId })
    .returning();

  res.status(201).json({
    id: fav.id,
    itemType: fav.itemType,
    itemId: fav.itemId,
    createdAt: fav.createdAt.toISOString(),
  });
});

// DELETE /favorites/:id
router.delete("/favorites/:id", async (req, res) => {
  const parsed = RemoveFavoriteParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  await db.delete(favoritesTable).where(eq(favoritesTable.id, parsed.data.id));
  res.status(204).end();
});

export default router;
