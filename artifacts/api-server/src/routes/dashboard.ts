import { Router } from "express";
import { db } from "@workspace/db";
import {
  accountsTable,
  channelsTable,
  moviesTable,
  seriesTable,
  favoritesTable,
  watchProgressTable,
  episodesTable,
} from "@workspace/db";
import { eq, desc, inArray, sql } from "drizzle-orm";

const router = Router();

// GET /dashboard
router.get("/dashboard", async (_req, res) => {
  const [
    accountRows,
    channelCount,
    movieCount,
    seriesCount,
    favoriteCount,
    recentProgress,
  ] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(accountsTable),
    db.select({ count: sql<number>`count(*)` }).from(channelsTable),
    db.select({ count: sql<number>`count(*)` }).from(moviesTable),
    db.select({ count: sql<number>`count(*)` }).from(seriesTable),
    db.select({ count: sql<number>`count(*)` }).from(favoritesTable),
    db
      .select()
      .from(watchProgressTable)
      .where(eq(watchProgressTable.itemType, "movie"))
      .orderBy(desc(watchProgressTable.updatedAt))
      .limit(10),
  ]);

  // Continue watching: enrich with movie/episode data
  const movieProgressIds = recentProgress.filter((p) => p.itemType === "movie").map((p) => p.itemId);
  const movies = movieProgressIds.length > 0
    ? await db.select().from(moviesTable).where(inArray(moviesTable.id, movieProgressIds))
    : [];
  const movieMap = new Map(movies.map((m) => [m.id, m]));

  const continueWatching = recentProgress
    .filter((p) => movieMap.has(p.itemId))
    .map((p) => {
      const m = movieMap.get(p.itemId)!;
      return {
        id: p.id,
        itemType: p.itemType,
        itemId: p.itemId,
        positionSeconds: p.positionSeconds,
        durationSeconds: p.durationSeconds,
        updatedAt: p.updatedAt.toISOString(),
        movie: {
          id: m.id,
          accountId: m.accountId,
          name: m.name,
          category: m.category,
          posterUrl: m.posterUrl,
          streamUrl: m.streamUrl,
          description: m.description,
          releaseDate: m.releaseDate,
          durationSeconds: m.durationSeconds,
          isFavorite: false,
          progressSeconds: p.positionSeconds,
          lastWatchedAt: p.updatedAt.toISOString(),
        },
      };
    });

  // Recent channels
  const recentChannelProgress = await db
    .select()
    .from(watchProgressTable)
    .where(eq(watchProgressTable.itemType, "channel"))
    .orderBy(desc(watchProgressTable.updatedAt))
    .limit(8);

  const recentChannelIds = recentChannelProgress.map((p) => p.itemId);
  const recentChannels = recentChannelIds.length > 0
    ? await db.select().from(channelsTable).where(inArray(channelsTable.id, recentChannelIds))
    : [];
  const channelMap = new Map(recentChannels.map((c) => [c.id, c]));

  const recentChannelsFormatted = recentChannelProgress
    .map((p) => {
      const c = channelMap.get(p.itemId);
      if (!c) return null;
      return {
        id: c.id,
        accountId: c.accountId,
        name: c.name,
        groupTitle: c.groupTitle,
        logoUrl: c.logoUrl,
        streamUrl: c.streamUrl,
        isFavorite: false,
        lastWatchedAt: p.updatedAt.toISOString(),
      };
    })
    .filter(Boolean);

  // Recent movies
  const recentMovieProgress = await db
    .select()
    .from(watchProgressTable)
    .where(eq(watchProgressTable.itemType, "movie"))
    .orderBy(desc(watchProgressTable.updatedAt))
    .limit(8);

  const recentMovieIds = recentMovieProgress.map((p) => p.itemId);
  const recentMovies = recentMovieIds.length > 0
    ? await db.select().from(moviesTable).where(inArray(moviesTable.id, recentMovieIds))
    : [];
  const recentMovieMap = new Map(recentMovies.map((m) => [m.id, m]));

  const recentMoviesFormatted = recentMovieProgress
    .map((p) => {
      const m = recentMovieMap.get(p.itemId);
      if (!m) return null;
      return {
        id: m.id,
        accountId: m.accountId,
        name: m.name,
        category: m.category,
        posterUrl: m.posterUrl,
        streamUrl: m.streamUrl,
        description: m.description,
        releaseDate: m.releaseDate,
        durationSeconds: m.durationSeconds,
        isFavorite: false,
        progressSeconds: p.positionSeconds,
        lastWatchedAt: p.updatedAt.toISOString(),
      };
    })
    .filter(Boolean);

  res.json({
    accountCount: Number(accountRows[0]?.count ?? 0),
    channelCount: Number(channelCount[0]?.count ?? 0),
    movieCount: Number(movieCount[0]?.count ?? 0),
    seriesCount: Number(seriesCount[0]?.count ?? 0),
    favoriteCount: Number(favoriteCount[0]?.count ?? 0),
    continueWatching,
    recentChannels: recentChannelsFormatted,
    recentMovies: recentMoviesFormatted,
  });
});

export default router;
