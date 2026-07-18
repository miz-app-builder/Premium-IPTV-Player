import { Router } from "express";
import { db } from "@workspace/db";
import {
  moviesTable,
  favoritesTable,
  watchProgressTable,
  accountsTable,
} from "@workspace/db";
import { eq, and, ilike, sql, desc, inArray } from "drizzle-orm";
import {
  ListMoviesQueryParams,
  ListMovieCategoriesQueryParams,
  ListRecentMoviesQueryParams,
  GetMovieParams,
} from "@workspace/api-zod";

const router = Router();

async function getHiddenAccountIds(): Promise<number[]> {
  const rows = await db.select({ id: accountsTable.id }).from(accountsTable).where(eq(accountsTable.isHidden, true));
  return rows.map((r) => r.id);
}

async function enrichMovies(rows: typeof moviesTable.$inferSelect[]) {
  const favorites = await db.select().from(favoritesTable).where(eq(favoritesTable.itemType, "movie"));
  const favSet = new Set(favorites.map((f) => f.itemId));
  const progress = await db.select().from(watchProgressTable).where(eq(watchProgressTable.itemType, "movie"));
  const progressMap = new Map(progress.map((p) => [p.itemId, p]));

  return rows.map((m) => ({
    id: m.id,
    accountId: m.accountId,
    name: m.name,
    category: m.category,
    posterUrl: m.posterUrl,
    streamUrl: m.streamUrl,
    description: m.description,
    releaseDate: m.releaseDate,
    durationSeconds: m.durationSeconds,
    isFavorite: favSet.has(m.id),
    progressSeconds: progressMap.get(m.id)?.positionSeconds ?? null,
    lastWatchedAt: progressMap.get(m.id)?.updatedAt?.toISOString() ?? null,
  }));
}

// GET /movies
router.get("/movies", async (req, res) => {
  const parsed = ListMoviesQueryParams.safeParse({
    accountId: req.query.accountId ? Number(req.query.accountId) : undefined,
    category: req.query.category,
    search: req.query.search,
    favoritesOnly: req.query.favoritesOnly === "true",
    limit: req.query.limit ? Number(req.query.limit) : 50,
    offset: req.query.offset ? Number(req.query.offset) : 0,
  });
  if (!parsed.success) { res.status(400).json({ error: "Invalid params" }); return; }
  const { accountId, category, search, favoritesOnly, limit, offset } = parsed.data;

  const hiddenIds = await getHiddenAccountIds();
  const favorites = await db.select().from(favoritesTable).where(eq(favoritesTable.itemType, "movie"));
  const favSet = new Set(favorites.map((f) => f.itemId));

  const conditions: any[] = [];
  if (hiddenIds.length > 0) conditions.push(sql`${moviesTable.accountId} NOT IN (${sql.join(hiddenIds.map(id => sql`${id}`), sql`, `)})`);
  if (accountId) conditions.push(eq(moviesTable.accountId, accountId));
  if (category) conditions.push(eq(moviesTable.category, category));
  if (search) conditions.push(ilike(moviesTable.name, `%${search}%`));
  if (favoritesOnly) {
    const ids = Array.from(favSet);
    if (ids.length === 0) { res.json({ items: [], total: 0 }); return; }
    conditions.push(inArray(moviesTable.id, ids));
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const [rows, countResult] = await Promise.all([
    db.select().from(moviesTable).where(where).limit(limit!).offset(offset!),
    db.select({ count: sql<number>`count(*)` }).from(moviesTable).where(where),
  ]);

  res.json({ items: await enrichMovies(rows), total: Number(countResult[0]?.count ?? 0) });
});

// GET /movies/categories
router.get("/movies/categories", async (req, res) => {
  const parsed = ListMovieCategoriesQueryParams.safeParse({ accountId: req.query.accountId ? Number(req.query.accountId) : undefined });
  const hiddenIds = await getHiddenAccountIds();
  const conditions: any[] = [];
  if (hiddenIds.length > 0) conditions.push(sql`${moviesTable.accountId} NOT IN (${sql.join(hiddenIds.map(id => sql`${id}`), sql`, `)})`);
  if (parsed.success && parsed.data.accountId) conditions.push(eq(moviesTable.accountId, parsed.data.accountId));
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select({ name: moviesTable.category, count: sql<number>`count(*)` })
    .from(moviesTable).where(where).groupBy(moviesTable.category).orderBy(desc(sql`count(*)`));

  res.json(rows.filter((r) => r.name).map((r) => ({ name: r.name!, count: Number(r.count) })));
});

// GET /movies/recent
router.get("/movies/recent", async (req, res) => {
  const parsed = ListRecentMoviesQueryParams.safeParse({ limit: req.query.limit ? Number(req.query.limit) : 10 });
  const limit = parsed.success ? (parsed.data.limit ?? 10) : 10;
  const hiddenIds = await getHiddenAccountIds();
  const hiddenSet = new Set(hiddenIds);

  const recent = await db.select().from(watchProgressTable).where(eq(watchProgressTable.itemType, "movie")).orderBy(desc(watchProgressTable.updatedAt)).limit(limit);
  if (recent.length === 0) { res.json([]); return; }

  const ids = recent.map((r) => r.itemId);
  const movies = await db.select().from(moviesTable).where(inArray(moviesTable.id, ids));
  const filtered = movies.filter((m) => !hiddenSet.has(m.accountId));
  const enriched = await enrichMovies(filtered);
  const movieMap = new Map(enriched.map((m) => [m.id, m]));

  res.json(recent.map((r) => movieMap.get(r.itemId)).filter(Boolean));
});

// POST /movies — manually add a movie to a playlist
router.post("/movies", async (req, res) => {
  const { accountId, name, streamUrl, category, posterUrl, description } = req.body as Record<string, unknown>;
  if (typeof accountId !== "number" || typeof name !== "string" || !name.trim()) {
    res.status(400).json({ error: "accountId and name are required" });
    return;
  }
  const [m] = await db
    .insert(moviesTable)
    .values({
      accountId,
      name: name.trim(),
      streamUrl: (typeof streamUrl === "string" && streamUrl.trim() ? streamUrl.trim() : undefined) as any,
      category: typeof category === "string" && category.trim() ? category.trim() : undefined,
      posterUrl: (typeof posterUrl === "string" && posterUrl.trim() ? posterUrl.trim() : undefined) as any,
      description: (typeof description === "string" && description.trim() ? description.trim() : undefined) as any,
      manuallyAdded: true,
    })
    .returning();
  const [enriched] = await enrichMovies([m]);
  res.status(201).json(enriched);
});

// PATCH /movies/:id — update name / category / streamUrl / posterUrl / description
router.patch("/movies/:id", async (req, res) => {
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
  const [m] = await db.update(moviesTable).set(updates as any).where(eq(moviesTable.id, id)).returning();
  if (!m) { res.status(404).json({ error: "Not found" }); return; }
  const [enriched] = await enrichMovies([m]);
  res.json(enriched);
});

// DELETE /movies/:id
router.delete("/movies/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  await db.delete(moviesTable).where(eq(moviesTable.id, id));
  res.status(204).end();
});

// GET /movies/:id
router.get("/movies/:id", async (req, res) => {
  const parsed = GetMovieParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) { res.status(400).json({ error: "Invalid id" }); return; }
  const [m] = await db.select().from(moviesTable).where(eq(moviesTable.id, parsed.data.id));
  if (!m) { res.status(404).json({ error: "Movie not found" }); return; }
  const [enriched] = await enrichMovies([m]);
  res.json(enriched);
});

export default router;
