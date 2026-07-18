import { Router } from "express";
import { db } from "@workspace/db";
import {
  seriesTable,
  seasonsTable,
  episodesTable,
  favoritesTable,
  watchProgressTable,
} from "@workspace/db";
import { eq, and, ilike, sql, desc, inArray, notInArray } from "drizzle-orm";
import {
  ListSeriesQueryParams,
  ListSeriesCategoriesQueryParams,
  GetSeriesByIdParams,
  ListSeasonsParams,
  ListEpisodesParams,
} from "@workspace/api-zod";
import { accountsTable } from "@workspace/db";

const router = Router();

async function getHiddenAccountIds(): Promise<number[]> {
  const rows = await db.select({ id: accountsTable.id }).from(accountsTable).where(eq(accountsTable.isHidden, true));
  return rows.map((r) => r.id);
}

async function enrichSeries(rows: typeof seriesTable.$inferSelect[]) {
  const favorites = await db
    .select()
    .from(favoritesTable)
    .where(eq(favoritesTable.itemType, "series"));
  const favMap = new Map(favorites.map((f) => [f.itemId, f.id]));

  const seasonCounts = await db
    .select({ seriesId: seasonsTable.seriesId, count: sql<number>`count(*)` })
    .from(seasonsTable)
    .groupBy(seasonsTable.seriesId);
  const seasonCountMap = new Map(seasonCounts.map((s) => [s.seriesId, Number(s.count)]));

  return rows.map((s) => ({
    id: s.id,
    accountId: s.accountId,
    name: s.name,
    category: s.category,
    posterUrl: s.posterUrl,
    streamUrl: (s as any).streamUrl ?? null,
    description: s.description,
    releaseDate: s.releaseDate,
    isFavorite: favMap.has(s.id),
    favoriteId: favMap.get(s.id) ?? null,
    seasonCount: seasonCountMap.get(s.id) ?? 0,
  }));
}

// GET /series
router.get("/series", async (req, res) => {
  const parsed = ListSeriesQueryParams.safeParse({
    accountId: req.query.accountId ? Number(req.query.accountId) : undefined,
    category: req.query.category,
    search: req.query.search,
    favoritesOnly: req.query.favoritesOnly === "true",
    limit: req.query.limit ? Number(req.query.limit) : 50,
    offset: req.query.offset ? Number(req.query.offset) : 0,
  });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid params" });
    return;
  }
  const { accountId, category, search, favoritesOnly, limit, offset } = parsed.data;

  const [favorites, hiddenIds] = await Promise.all([
    db.select().from(favoritesTable).where(eq(favoritesTable.itemType, "series")),
    getHiddenAccountIds(),
  ]);
  const favSet = new Set(favorites.map((f) => f.itemId));

  const conditions = [];
  // Always exclude series from hidden accounts (unless a specific accountId is requested)
  if (!accountId && hiddenIds.length > 0) {
    conditions.push(notInArray(seriesTable.accountId, hiddenIds));
  }
  if (accountId) conditions.push(eq(seriesTable.accountId, accountId));
  if (category) conditions.push(eq(seriesTable.category, category));
  if (search) conditions.push(ilike(seriesTable.name, `%${search}%`));
  if (favoritesOnly) {
    const ids = Array.from(favSet);
    if (ids.length === 0) {
      res.json({ items: [], total: 0 });
      return;
    }
    conditions.push(inArray(seriesTable.id, ids));
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const [rows, countResult] = await Promise.all([
    db.select().from(seriesTable).where(where).limit(limit!).offset(offset!),
    db.select({ count: sql<number>`count(*)` }).from(seriesTable).where(where),
  ]);

  res.json({
    items: await enrichSeries(rows),
    total: Number(countResult[0]?.count ?? 0),
  });
});

// GET /series/categories
router.get("/series/categories", async (req, res) => {
  const parsed = ListSeriesCategoriesQueryParams.safeParse({
    accountId: req.query.accountId ? Number(req.query.accountId) : undefined,
  });
  const hiddenIds = await getHiddenAccountIds();
  const conditions = [];
  if (parsed.success && parsed.data.accountId) {
    conditions.push(eq(seriesTable.accountId, parsed.data.accountId));
  } else if (hiddenIds.length > 0) {
    conditions.push(notInArray(seriesTable.accountId, hiddenIds));
  }
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select({ name: seriesTable.category, count: sql<number>`count(*)` })
    .from(seriesTable)
    .where(where)
    .groupBy(seriesTable.category)
    .orderBy(desc(sql`count(*)`));

  res.json(
    rows.filter((r) => r.name).map((r) => ({ name: r.name!, count: Number(r.count) }))
  );
});

// POST /series — manually add a series to a playlist
router.post("/series", async (req, res) => {
  const { accountId, name, category, posterUrl, description, streamUrl } = req.body as Record<string, unknown>;
  if (typeof accountId !== "number" || typeof name !== "string" || !name.trim()) {
    res.status(400).json({ error: "accountId and name are required" });
    return;
  }
  const [s] = await db
    .insert(seriesTable)
    .values({
      accountId,
      name: name.trim(),
      category: typeof category === "string" && category.trim() ? category.trim() : undefined,
      posterUrl: (typeof posterUrl === "string" && posterUrl.trim() ? posterUrl.trim() : undefined) as any,
      description: (typeof description === "string" && description.trim() ? description.trim() : undefined) as any,
      streamUrl: (typeof streamUrl === "string" && streamUrl.trim() ? streamUrl.trim() : undefined) as any,
      manuallyAdded: true,
    })
    .returning();
  res.status(201).json({ ...s, streamUrl: (s as any).streamUrl ?? null });
});

// PATCH /series/:id — update name / category / streamUrl / posterUrl / description
router.patch("/series/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const { name, category, streamUrl, posterUrl, description } = req.body as Record<string, unknown>;
  const updates: Record<string, string | null | undefined> = {};
  if (typeof name === "string" && name.trim()) updates.name = name.trim();
  if (category !== undefined) updates.category = typeof category === "string" ? category : null;
  if (streamUrl !== undefined) updates.streamUrl = typeof streamUrl === "string" && streamUrl.trim() ? streamUrl.trim() : null;
  if (posterUrl !== undefined) updates.posterUrl = typeof posterUrl === "string" && posterUrl.trim() ? posterUrl.trim() : null;
  if (description !== undefined) updates.description = typeof description === "string" && description.trim() ? description.trim() : null;
  if (Object.keys(updates).length === 0) { res.status(400).json({ error: "No fields to update" }); return; }
  const [s] = await db.update(seriesTable).set(updates as any).where(eq(seriesTable.id, id)).returning();
  if (!s) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ ...s, streamUrl: (s as any).streamUrl ?? null });
});

// DELETE /series/:id
router.delete("/series/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  await db.delete(seriesTable).where(eq(seriesTable.id, id));
  res.status(204).end();
});

// GET /series/:id
router.get("/series/:id", async (req, res) => {
  const parsed = GetSeriesByIdParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const [s] = await db
    .select()
    .from(seriesTable)
    .where(eq(seriesTable.id, parsed.data.id));
  if (!s) {
    res.status(404).json({ error: "Series not found" });
    return;
  }

  const [fav] = await db
    .select()
    .from(favoritesTable)
    .where(and(eq(favoritesTable.itemType, "series"), eq(favoritesTable.itemId, s.id)));

  const seasons = await db
    .select()
    .from(seasonsTable)
    .where(eq(seasonsTable.seriesId, s.id))
    .orderBy(seasonsTable.seasonNum);

  const episodeCounts = await db
    .select({ seasonId: episodesTable.seasonId, count: sql<number>`count(*)` })
    .from(episodesTable)
    .where(inArray(episodesTable.seasonId, seasons.map((s) => s.id)))
    .groupBy(episodesTable.seasonId);
  const epCountMap = new Map(episodeCounts.map((e) => [e.seasonId, Number(e.count)]));

  res.json({
    id: s.id,
    accountId: s.accountId,
    name: s.name,
    category: s.category,
    posterUrl: s.posterUrl,
    streamUrl: (s as any).streamUrl ?? null,
    description: s.description,
    releaseDate: s.releaseDate,
    isFavorite: !!fav,
    seasons: seasons.map((season) => ({
      id: season.id,
      seriesId: season.seriesId,
      seasonNum: season.seasonNum,
      name: season.name,
      episodeCount: epCountMap.get(season.id) ?? 0,
    })),
  });
});

// GET /series/:id/seasons
router.get("/series/:id/seasons", async (req, res) => {
  const parsed = ListSeasonsParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const seasons = await db
    .select()
    .from(seasonsTable)
    .where(eq(seasonsTable.seriesId, parsed.data.id))
    .orderBy(seasonsTable.seasonNum);

  const episodeCounts = await db
    .select({ seasonId: episodesTable.seasonId, count: sql<number>`count(*)` })
    .from(episodesTable)
    .where(inArray(episodesTable.seasonId, seasons.map((s) => s.id)))
    .groupBy(episodesTable.seasonId);
  const epCountMap = new Map(episodeCounts.map((e) => [e.seasonId, Number(e.count)]));

  res.json(
    seasons.map((s) => ({
      id: s.id,
      seriesId: s.seriesId,
      seasonNum: s.seasonNum,
      name: s.name,
      episodeCount: epCountMap.get(s.id) ?? 0,
    }))
  );
});

// GET /series/:id/seasons/:seasonNum/episodes
router.get("/series/:id/seasons/:seasonNum/episodes", async (req, res) => {
  const parsed = ListEpisodesParams.safeParse({
    id: Number(req.params.id),
    seasonNum: Number(req.params.seasonNum),
  });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid params" });
    return;
  }

  const [season] = await db
    .select()
    .from(seasonsTable)
    .where(
      and(
        eq(seasonsTable.seriesId, parsed.data.id),
        eq(seasonsTable.seasonNum, parsed.data.seasonNum)
      )
    );
  if (!season) {
    res.json([]);
    return;
  }

  const episodes = await db
    .select()
    .from(episodesTable)
    .where(eq(episodesTable.seasonId, season.id))
    .orderBy(episodesTable.episodeNum);

  const progress = await db
    .select()
    .from(watchProgressTable)
    .where(
      and(
        eq(watchProgressTable.itemType, "episode"),
        inArray(
          watchProgressTable.itemId,
          episodes.map((e) => e.id)
        )
      )
    );
  const progressMap = new Map(progress.map((p) => [p.itemId, p.positionSeconds]));

  res.json(
    episodes.map((ep) => ({
      id: ep.id,
      seasonId: ep.seasonId,
      episodeNum: ep.episodeNum,
      name: ep.name,
      streamUrl: ep.streamUrl,
      durationSeconds: ep.durationSeconds,
      airDate: ep.airDate,
      progressSeconds: progressMap.get(ep.id) ?? null,
    }))
  );
});

export default router;
