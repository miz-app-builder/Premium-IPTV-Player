import { Router } from "express";
import { db } from "@workspace/db";
import {
  channelsTable,
  favoritesTable,
  watchProgressTable,
  accountsTable,
} from "@workspace/db";
import { eq, and, ilike, sql, desc, inArray, ne } from "drizzle-orm";
import {
  ListChannelsQueryParams,
  ListChannelCategoriesQueryParams,
  ListRecentChannelsQueryParams,
  GetChannelParams,
} from "@workspace/api-zod";

const router = Router();

/** IDs of accounts that are hidden — used to exclude their content */
async function getHiddenAccountIds(): Promise<number[]> {
  const rows = await db
    .select({ id: accountsTable.id })
    .from(accountsTable)
    .where(eq(accountsTable.isHidden, true));
  return rows.map((r) => r.id);
}

function formatChannel(ch: typeof channelsTable.$inferSelect, isFavorite = false, lastWatchedAt: string | null = null, favoriteId: number | null = null) {
  return {
    id: ch.id,
    accountId: ch.accountId,
    name: ch.name,
    groupTitle: ch.groupTitle,
    logoUrl: ch.logoUrl,
    streamUrl: ch.streamUrl,
    isFavorite,
    favoriteId,
    lastWatchedAt,
  };
}

// GET /channels
router.get("/channels", async (req, res) => {
  const parsed = ListChannelsQueryParams.safeParse({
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

  const hiddenIds = await getHiddenAccountIds();

  const favorites = await db.select().from(favoritesTable).where(eq(favoritesTable.itemType, "channel"));
  const favMap = new Map(favorites.map((f) => [f.itemId, f.id]));

  const conditions: ReturnType<typeof eq>[] = [];
  if (hiddenIds.length > 0) conditions.push(sql`${channelsTable.accountId} NOT IN (${sql.join(hiddenIds.map(id => sql`${id}`), sql`, `)})` as any);
  if (accountId) conditions.push(eq(channelsTable.accountId, accountId));
  if (category) conditions.push(eq(channelsTable.groupTitle, category));
  if (search) conditions.push(ilike(channelsTable.name, `%${search}%`));
  if (favoritesOnly) {
    const favIds = Array.from(favMap.keys());
    if (favIds.length === 0) { res.json({ items: [], total: 0 }); return; }
    conditions.push(inArray(channelsTable.id, favIds));
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [rows, countResult] = await Promise.all([
    db.select().from(channelsTable).where(where).limit(limit!).offset(offset!),
    db.select({ count: sql<number>`count(*)` }).from(channelsTable).where(where),
  ]);

  const progress = await db.select().from(watchProgressTable).where(eq(watchProgressTable.itemType, "channel"));
  const progressMap = new Map(progress.map((p) => [p.itemId, p.updatedAt?.toISOString() ?? null]));

  res.json({
    items: rows.map((ch) => formatChannel(ch, favMap.has(ch.id), progressMap.get(ch.id) ?? null, favMap.get(ch.id) ?? null)),
    total: Number(countResult[0]?.count ?? 0),
  });
});

// GET /channels/categories
router.get("/channels/categories", async (req, res) => {
  const parsed = ListChannelCategoriesQueryParams.safeParse({
    accountId: req.query.accountId ? Number(req.query.accountId) : undefined,
  });
  const hiddenIds = await getHiddenAccountIds();
  const conditions: any[] = [];
  if (hiddenIds.length > 0) conditions.push(sql`${channelsTable.accountId} NOT IN (${sql.join(hiddenIds.map(id => sql`${id}`), sql`, `)})`);
  if (parsed.success && parsed.data.accountId) conditions.push(eq(channelsTable.accountId, parsed.data.accountId));
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select({ name: channelsTable.groupTitle, count: sql<number>`count(*)` })
    .from(channelsTable)
    .where(where)
    .groupBy(channelsTable.groupTitle)
    .orderBy(desc(sql`count(*)`));

  res.json(rows.filter((r) => r.name).map((r) => ({ name: r.name!, count: Number(r.count) })));
});

// GET /channels/recent
router.get("/channels/recent", async (req, res) => {
  const parsed = ListRecentChannelsQueryParams.safeParse({ limit: req.query.limit ? Number(req.query.limit) : 10 });
  const limit = parsed.success ? (parsed.data.limit ?? 10) : 10;
  const hiddenIds = await getHiddenAccountIds();

  const recent = await db
    .select()
    .from(watchProgressTable)
    .where(eq(watchProgressTable.itemType, "channel"))
    .orderBy(desc(watchProgressTable.updatedAt))
    .limit(limit);

  if (recent.length === 0) { res.json([]); return; }

  const ids = recent.map((r) => r.itemId);
  const channels = await db.select().from(channelsTable).where(inArray(channelsTable.id, ids));
  const favorites = await db.select().from(favoritesTable).where(eq(favoritesTable.itemType, "channel"));
  const favMap2 = new Map(favorites.map((f) => [f.itemId, f.id]));
  const channelMap = new Map(channels.map((c) => [c.id, c]));
  const hiddenSet = new Set(hiddenIds);

  const result = recent
    .map((r) => {
      const ch = channelMap.get(r.itemId);
      if (!ch || hiddenSet.has(ch.accountId)) return null;
      return formatChannel(ch, favMap2.has(ch.id), r.updatedAt?.toISOString() ?? null, favMap2.get(ch.id) ?? null);
    })
    .filter(Boolean);

  res.json(result);
});

// POST /channels — manually add a channel to a playlist
router.post("/channels", async (req, res) => {
  const { accountId, name, streamUrl, groupTitle, logoUrl } = req.body as Record<string, unknown>;
  if (typeof accountId !== "number" || typeof name !== "string" || !name.trim()) {
    res.status(400).json({ error: "accountId and name are required" });
    return;
  }
  if (typeof streamUrl !== "string" || !streamUrl.trim()) {
    res.status(400).json({ error: "streamUrl is required" });
    return;
  }
  const [ch] = await db
    .insert(channelsTable)
    .values({
      accountId,
      name: name.trim(),
      streamUrl: streamUrl.trim(),
      groupTitle: typeof groupTitle === "string" && groupTitle.trim() ? groupTitle.trim() : null,
      logoUrl: typeof logoUrl === "string" && logoUrl.trim() ? logoUrl.trim() : null,
      manuallyAdded: true,
    })
    .returning();
  res.status(201).json(formatChannel(ch));
});

// PATCH /channels/:id — update name / groupTitle / streamUrl / logoUrl
router.patch("/channels/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const { name, groupTitle, streamUrl, logoUrl } = req.body as Record<string, unknown>;
  const updates: Partial<typeof channelsTable.$inferInsert> = {};
  if (typeof name === "string" && name.trim()) updates.name = name.trim();
  if (groupTitle !== undefined) updates.groupTitle = typeof groupTitle === "string" ? groupTitle : null;
  if (typeof streamUrl === "string" && streamUrl.trim()) updates.streamUrl = streamUrl.trim();
  if (logoUrl !== undefined) updates.logoUrl = typeof logoUrl === "string" && logoUrl.trim() ? logoUrl.trim() : null;
  if (Object.keys(updates).length === 0) { res.status(400).json({ error: "No fields to update" }); return; }
  const [ch] = await db.update(channelsTable).set(updates).where(eq(channelsTable.id, id)).returning();
  if (!ch) { res.status(404).json({ error: "Not found" }); return; }
  res.json(formatChannel(ch));
});

// DELETE /channels/:id
router.delete("/channels/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  await db.delete(channelsTable).where(eq(channelsTable.id, id));
  res.status(204).end();
});

// GET /channels/:id
router.get("/channels/:id", async (req, res) => {
  const parsed = GetChannelParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) { res.status(400).json({ error: "Invalid id" }); return; }
  const [ch] = await db.select().from(channelsTable).where(eq(channelsTable.id, parsed.data.id));
  if (!ch) { res.status(404).json({ error: "Channel not found" }); return; }
  const [fav] = await db.select().from(favoritesTable).where(and(eq(favoritesTable.itemType, "channel"), eq(favoritesTable.itemId, ch.id)));
  res.json(formatChannel(ch, !!fav, null, fav?.id ?? null));
});

export default router;
