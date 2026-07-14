import { Router } from "express";
import { db } from "@workspace/db";
import {
  watchProgressTable,
  channelsTable,
  moviesTable,
  episodesTable,
} from "@workspace/db";
import { eq, and, desc, inArray } from "drizzle-orm";
import {
  ListProgressQueryParams,
  UpdateProgressParams,
  UpdateProgressBody,
  DeleteProgressParams,
} from "@workspace/api-zod";

const router = Router();

// GET /progress
router.get("/progress", async (req, res) => {
  const parsed = ListProgressQueryParams.safeParse({
    itemType: req.query.itemType,
    limit: req.query.limit ? Number(req.query.limit) : 20,
  });
  const conditions = [];
  if (parsed.success && parsed.data.itemType) {
    conditions.push(eq(watchProgressTable.itemType, parsed.data.itemType));
  }
  const limit = parsed.success ? (parsed.data.limit ?? 20) : 20;
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const entries = await db
    .select()
    .from(watchProgressTable)
    .where(where)
    .orderBy(desc(watchProgressTable.updatedAt))
    .limit(limit);

  const channelIds = entries.filter((e) => e.itemType === "channel").map((e) => e.itemId);
  const movieIds = entries.filter((e) => e.itemType === "movie").map((e) => e.itemId);
  const episodeIds = entries.filter((e) => e.itemType === "episode").map((e) => e.itemId);

  const [channels, movies, episodes] = await Promise.all([
    channelIds.length > 0
      ? db.select().from(channelsTable).where(inArray(channelsTable.id, channelIds))
      : Promise.resolve([]),
    movieIds.length > 0
      ? db.select().from(moviesTable).where(inArray(moviesTable.id, movieIds))
      : Promise.resolve([]),
    episodeIds.length > 0
      ? db.select().from(episodesTable).where(inArray(episodesTable.id, episodeIds))
      : Promise.resolve([]),
  ]);

  const channelMap = new Map(channels.map((c) => [c.id, c]));
  const movieMap = new Map(movies.map((m) => [m.id, m]));
  const episodeMap = new Map(episodes.map((e) => [e.id, e]));

  res.json(
    entries.map((p) => ({
      id: p.id,
      itemType: p.itemType,
      itemId: p.itemId,
      positionSeconds: p.positionSeconds,
      durationSeconds: p.durationSeconds,
      updatedAt: p.updatedAt.toISOString(),
      channel: p.itemType === "channel" && channelMap.has(p.itemId)
        ? { ...channelMap.get(p.itemId)!, isFavorite: false, lastWatchedAt: null }
        : undefined,
      movie: p.itemType === "movie" && movieMap.has(p.itemId)
        ? { ...movieMap.get(p.itemId)!, isFavorite: false, progressSeconds: p.positionSeconds, lastWatchedAt: p.updatedAt.toISOString() }
        : undefined,
      episode: p.itemType === "episode" && episodeMap.has(p.itemId)
        ? { ...episodeMap.get(p.itemId)!, progressSeconds: p.positionSeconds }
        : undefined,
    }))
  );
});

// PUT /progress/:itemType/:itemId
router.put("/progress/:itemType/:itemId", async (req, res) => {
  const paramsParsed = UpdateProgressParams.safeParse({
    itemType: req.params.itemType,
    itemId: Number(req.params.itemId),
  });
  const bodyParsed = UpdateProgressBody.safeParse(req.body);

  if (!paramsParsed.success || !bodyParsed.success) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }

  const { itemType, itemId } = paramsParsed.data;
  const { positionSeconds, durationSeconds } = bodyParsed.data;

  // Upsert
  const existing = await db
    .select()
    .from(watchProgressTable)
    .where(
      and(
        eq(watchProgressTable.itemType, itemType),
        eq(watchProgressTable.itemId, itemId)
      )
    );

  let result;
  if (existing.length > 0) {
    const [updated] = await db
      .update(watchProgressTable)
      .set({ positionSeconds, durationSeconds: durationSeconds ?? null, updatedAt: new Date() })
      .where(eq(watchProgressTable.id, existing[0].id))
      .returning();
    result = updated;
  } else {
    const [created] = await db
      .insert(watchProgressTable)
      .values({ itemType, itemId, positionSeconds, durationSeconds: durationSeconds ?? null })
      .returning();
    result = created;
  }

  res.json({
    id: result.id,
    itemType: result.itemType,
    itemId: result.itemId,
    positionSeconds: result.positionSeconds,
    durationSeconds: result.durationSeconds,
    updatedAt: result.updatedAt.toISOString(),
  });
});

// DELETE /progress/:itemType/:itemId
router.delete("/progress/:itemType/:itemId", async (req, res) => {
  const parsed = DeleteProgressParams.safeParse({
    itemType: req.params.itemType,
    itemId: Number(req.params.itemId),
  });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid params" });
    return;
  }
  await db
    .delete(watchProgressTable)
    .where(
      and(
        eq(watchProgressTable.itemType, parsed.data.itemType),
        eq(watchProgressTable.itemId, parsed.data.itemId)
      )
    );
  res.status(204).end();
});

export default router;
