import { Router } from "express";
import { db } from "@workspace/db";
import {
  accountsTable,
  channelsTable,
  moviesTable,
  seriesTable,
  seasonsTable,
  episodesTable,
} from "@workspace/db";
import { eq, sql, ne, and, inArray } from "drizzle-orm";
import { CreateAccountBody, SyncAccountParams, GetAccountParams, DeleteAccountParams } from "@workspace/api-zod";
const router = Router();

function formatAccount(a: typeof accountsTable.$inferSelect) {
  return {
    id: a.id,
    name: a.name,
    type: a.type,
    url: a.url ?? null,
    serverUrl: a.serverUrl ?? null,
    username: a.username ?? null,
    lastSyncedAt: a.lastSyncedAt?.toISOString() ?? null,
    channelCount: a.channelCount,
    movieCount: a.movieCount,
    seriesCount: a.seriesCount,
    isLocked: a.isLocked,
    isHidden: a.isHidden,
    createdAt: a.createdAt.toISOString(),
  };
}

// GET /accounts  — hidden accounts excluded unless ?includeHidden=true
router.get("/accounts", async (req, res) => {
  const includeHidden = req.query.includeHidden === "true";
  const accounts = includeHidden
    ? await db.select().from(accountsTable).orderBy(accountsTable.createdAt)
    : await db.select().from(accountsTable).where(eq(accountsTable.isHidden, false)).orderBy(accountsTable.createdAt);

  if (accounts.length === 0) {
    res.json([]);
    return;
  }

  const accountIds = accounts.map((a) => a.id);

  // Fetch live counts from the actual content tables
  const [channelCounts, movieCounts, seriesCounts] = await Promise.all([
    db.select({ accountId: channelsTable.accountId, count: sql<number>`count(*)` })
      .from(channelsTable)
      .where(sql`${channelsTable.accountId} IN (${sql.join(accountIds.map((id) => sql`${id}`), sql`, `)})`)
      .groupBy(channelsTable.accountId),
    db.select({ accountId: moviesTable.accountId, count: sql<number>`count(*)` })
      .from(moviesTable)
      .where(sql`${moviesTable.accountId} IN (${sql.join(accountIds.map((id) => sql`${id}`), sql`, `)})`)
      .groupBy(moviesTable.accountId),
    db.select({ accountId: seriesTable.accountId, count: sql<number>`count(*)` })
      .from(seriesTable)
      .where(sql`${seriesTable.accountId} IN (${sql.join(accountIds.map((id) => sql`${id}`), sql`, `)})`)
      .groupBy(seriesTable.accountId),
  ]);

  const chMap = new Map(channelCounts.map((r) => [r.accountId, Number(r.count)]));
  const mvMap = new Map(movieCounts.map((r) => [r.accountId, Number(r.count)]));
  const srMap = new Map(seriesCounts.map((r) => [r.accountId, Number(r.count)]));

  res.json(accounts.map((a) => ({
    ...formatAccount(a),
    channelCount: chMap.get(a.id) ?? 0,
    movieCount:   mvMap.get(a.id) ?? 0,
    seriesCount:  srMap.get(a.id) ?? 0,
  })));
});

// POST /accounts
router.post("/accounts", async (req, res) => {
  const parsed = CreateAccountBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }
  const data = parsed.data;
  const [account] = await db
    .insert(accountsTable)
    .values({
      name: data.name,
      type: data.type,
      url: data.url ?? null,
      serverUrl: data.serverUrl ?? null,
      username: data.username ?? null,
      password: data.password ?? null,
    })
    .returning();
  res.status(201).json(formatAccount(account));
});

// GET /accounts/:id
router.get("/accounts/:id", async (req, res) => {
  const parsed = GetAccountParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const [account] = await db
    .select()
    .from(accountsTable)
    .where(eq(accountsTable.id, parsed.data.id));
  if (!account) {
    res.status(404).json({ error: "Account not found" });
    return;
  }
  res.json(formatAccount(account));
});

// PATCH /accounts/:id — update name / url / serverUrl / username / password / isLocked / isHidden
router.patch("/accounts/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const body = req.body as Record<string, unknown>;
  if (
    (body.name       !== undefined && (typeof body.name !== "string" || body.name.length < 1)) ||
    (body.url        !== undefined && typeof body.url !== "string") ||
    (body.serverUrl  !== undefined && typeof body.serverUrl !== "string") ||
    (body.username   !== undefined && typeof body.username !== "string") ||
    (body.password   !== undefined && typeof body.password !== "string") ||
    (body.isLocked   !== undefined && typeof body.isLocked !== "boolean") ||
    (body.isHidden   !== undefined && typeof body.isHidden !== "boolean")
  ) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }

  const updates: Partial<typeof accountsTable.$inferInsert> = {};
  if (body.name      !== undefined) updates.name      = body.name      as string;
  if (body.url       !== undefined) updates.url       = body.url       as string;
  if (body.serverUrl !== undefined) updates.serverUrl = body.serverUrl as string;
  if (body.username  !== undefined) updates.username  = body.username  as string;
  if (body.password  !== undefined) updates.password  = body.password  as string;
  if (body.isLocked  !== undefined) updates.isLocked  = body.isLocked  as boolean;
  if (body.isHidden  !== undefined) updates.isHidden  = body.isHidden  as boolean;

  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: "No fields to update" });
    return;
  }

  const [account] = await db
    .update(accountsTable)
    .set(updates)
    .where(eq(accountsTable.id, id))
    .returning();

  if (!account) { res.status(404).json({ error: "Account not found" }); return; }
  res.json(formatAccount(account));
});

// DELETE /accounts/:id
router.delete("/accounts/:id", async (req, res) => {
  const parsed = DeleteAccountParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  await db.delete(accountsTable).where(eq(accountsTable.id, parsed.data.id));
  res.status(204).end();
});

// POST /accounts/:id/sync
router.post("/accounts/:id/sync", async (req, res) => {
  const parsed = SyncAccountParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const [account] = await db
    .select()
    .from(accountsTable)
    .where(eq(accountsTable.id, parsed.data.id));
  if (!account) {
    res.status(404).json({ error: "Account not found" });
    return;
  }

  let channelCount = 0;
  let movieCount = 0;
  let seriesCount = 0;

  try {
    if (account.type === "m3u_url" && account.url) {
      let text: string;
      if (account.url.startsWith("data:")) {
        // Inline M3U content encoded as data URI (from local file import)
        const base64Match = account.url.match(/^data:[^;]+;base64,(.+)$/s);
        if (!base64Match) throw new Error("Invalid data URI format");
        text = Buffer.from(base64Match[1], "base64").toString("utf-8");
      } else {
        const response = await fetch(account.url, { signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        text = await response.text();
      }
      const entries = parseM3U(text);

      // ── Classify new entries ────────────────────────────────────────────
      const newChannelEntries: M3UEntry[] = [];
      const newMovieEntries:  M3UEntry[] = [];
      const newSeriesMap = new Map<string, M3UEntry>(); // name → first entry
      for (const entry of entries) {
        if (!entry.streamUrl) continue;
        if (entry.streamUrl.includes("/movie/") || entry.group?.toLowerCase().includes("movie") || entry.group?.toLowerCase().includes("vod")) {
          newMovieEntries.push(entry);
        } else if (entry.streamUrl.includes("/series/") || entry.group?.toLowerCase().includes("series")) {
          if (!newSeriesMap.has(entry.name)) newSeriesMap.set(entry.name, entry);
        } else {
          newChannelEntries.push(entry);
        }
      }

      const newChannelUrlSet = new Set(newChannelEntries.map((e) => e.streamUrl!));
      const newMovieUrlSet   = new Set(newMovieEntries.map((e) => e.streamUrl!));
      const newSeriesNameSet = new Set(newSeriesMap.keys());

      // ── Smart delete: only remove synced items absent from new playlist ─
      // Items added manually (manuallyAdded=true OR URL not in playlist) are preserved.
      const [existingSyncedChannels, existingSyncedMovies, existingSyncedSeries] = await Promise.all([
        db.select({ id: channelsTable.id, streamUrl: channelsTable.streamUrl })
          .from(channelsTable).where(and(eq(channelsTable.accountId, account.id), eq(channelsTable.manuallyAdded, false))),
        db.select({ id: moviesTable.id, streamUrl: moviesTable.streamUrl })
          .from(moviesTable).where(and(eq(moviesTable.accountId, account.id), eq(moviesTable.manuallyAdded, false))),
        db.select({ id: seriesTable.id, name: seriesTable.name })
          .from(seriesTable).where(and(eq(seriesTable.accountId, account.id), eq(seriesTable.manuallyAdded, false))),
      ]);

      const staleChannelIds = existingSyncedChannels.filter((c) => !newChannelUrlSet.has(c.streamUrl)).map((c) => c.id);
      const staleMovieIds   = existingSyncedMovies.filter((m) => m.streamUrl && !newMovieUrlSet.has(m.streamUrl)).map((m) => m.id);
      const staleSeriesIds  = existingSyncedSeries.filter((s) => !newSeriesNameSet.has(s.name)).map((s) => s.id);

      for (let i = 0; i < staleChannelIds.length; i += 500) await db.delete(channelsTable).where(inArray(channelsTable.id, staleChannelIds.slice(i, i + 500)));
      for (let i = 0; i < staleMovieIds.length;   i += 500) await db.delete(moviesTable).where(inArray(moviesTable.id, staleMovieIds.slice(i, i + 500)));
      for (let i = 0; i < staleSeriesIds.length;  i += 500) await db.delete(seriesTable).where(inArray(seriesTable.id, staleSeriesIds.slice(i, i + 500)));

      // ── Build "all existing" sets to skip items already in DB ───────────
      const [allExistingChannels, allExistingMovies, allExistingSeries] = await Promise.all([
        db.select({ streamUrl: channelsTable.streamUrl }).from(channelsTable).where(eq(channelsTable.accountId, account.id)),
        db.select({ streamUrl: moviesTable.streamUrl }).from(moviesTable).where(eq(moviesTable.accountId, account.id)),
        db.select({ name: seriesTable.name }).from(seriesTable).where(eq(seriesTable.accountId, account.id)),
      ]);
      const existingChannelUrlSet = new Set(allExistingChannels.map((c) => c.streamUrl));
      const existingMovieUrlSet   = new Set(allExistingMovies.map((m) => m.streamUrl));
      const existingSeriesNameSet = new Set(allExistingSeries.map((s) => s.name));

      // ── Insert new channels ─────────────────────────────────────────────
      const channelBatch = newChannelEntries
        .filter((e) => !existingChannelUrlSet.has(e.streamUrl!))
        .map((e) => ({ accountId: account.id, name: e.name, streamUrl: e.streamUrl!, groupTitle: e.group ?? null, logoUrl: e.logo ?? null }));
      for (let i = 0; i < channelBatch.length; i += 500) {
        await db.insert(channelsTable).values(channelBatch.slice(i, i + 500));
      }
      channelCount = channelBatch.length;

      // ── Insert new movies ───────────────────────────────────────────────
      const movieBatch = newMovieEntries
        .filter((e) => !existingMovieUrlSet.has(e.streamUrl!))
        .map((e) => ({ accountId: account.id, name: e.name, streamUrl: e.streamUrl!, category: e.group ?? null, posterUrl: e.logo ?? null }));
      for (let i = 0; i < movieBatch.length; i += 500) {
        await db.insert(moviesTable).values(movieBatch.slice(i, i + 500));
      }
      movieCount = movieBatch.length;

      // ── Insert new series ───────────────────────────────────────────────
      for (const [seriesName, entry] of newSeriesMap) {
        if (existingSeriesNameSet.has(seriesName)) continue;
        const [s] = await db.insert(seriesTable).values({ accountId: account.id, name: seriesName, category: entry.group ?? null, posterUrl: entry.logo ?? null }).returning();
        const [season] = await db.insert(seasonsTable).values({ seriesId: s.id, seasonNum: 1, name: "Season 1" }).returning();
        await db.insert(episodesTable).values({ seasonId: season.id, episodeNum: 1, name: seriesName, streamUrl: entry.streamUrl! });
        seriesCount++;
      }
    } else if (account.type === "xtream" && account.serverUrl && account.username && account.password) {
      const base = `${account.serverUrl}/player_api.php?username=${encodeURIComponent(account.username)}&password=${encodeURIComponent(account.password)}`;

      const [liveCats, liveStreams, vodStreams, seriesStreams] = await Promise.allSettled([
        fetch(`${base}&action=get_live_categories`, { signal: AbortSignal.timeout(15000) }).then((r) => r.json()),
        fetch(`${base}&action=get_live_streams`, { signal: AbortSignal.timeout(20000) }).then((r) => r.json()),
        fetch(`${base}&action=get_vod_streams`, { signal: AbortSignal.timeout(20000) }).then((r) => r.json()),
        fetch(`${base}&action=get_series`, { signal: AbortSignal.timeout(20000) }).then((r) => r.json()),
      ]);

      const catMap: Record<string, string> = {};
      if (liveCats.status === "fulfilled" && Array.isArray(liveCats.value)) {
        for (const c of liveCats.value) catMap[c.category_id] = c.category_name;
      }

      // ── Build new Xtream data sets ──────────────────────────────────────
      const newXtreamChannels: { accountId: number; name: string; groupTitle: string | null; logoUrl: string | null; streamUrl: string }[] = [];
      const newXtreamMovies:   { accountId: number; name: string; category: string | null; posterUrl: string | null; streamUrl: string }[] = [];
      const newXtreamSeriesNames = new Set<string>();

      if (liveStreams.status === "fulfilled" && Array.isArray(liveStreams.value)) {
        for (const s of liveStreams.value.slice(0, 2000)) {
          newXtreamChannels.push({
            accountId: account.id,
            name: String(s.name ?? "Unknown"),
            groupTitle: catMap[String(s.category_id)] ?? null,
            logoUrl: s.stream_icon ? String(s.stream_icon) : null,
            streamUrl: `${account.serverUrl}/live/${account.username}/${account.password}/${s.stream_id}.m3u8`,
          });
        }
      }
      if (vodStreams.status === "fulfilled" && Array.isArray(vodStreams.value)) {
        for (const s of vodStreams.value.slice(0, 2000)) {
          newXtreamMovies.push({
            accountId: account.id,
            name: String(s.name ?? "Unknown"),
            category: s.category_name ? String(s.category_name) : null,
            posterUrl: s.stream_icon ? String(s.stream_icon) : null,
            streamUrl: `${account.serverUrl}/movie/${account.username}/${account.password}/${s.stream_id}.mp4`,
          });
        }
      }
      if (seriesStreams.status === "fulfilled" && Array.isArray(seriesStreams.value)) {
        for (const s of seriesStreams.value.slice(0, 500)) {
          newXtreamSeriesNames.add(String(s.name ?? "Unknown"));
        }
      }

      const newXtreamChannelUrlSet = new Set(newXtreamChannels.map((c) => c.streamUrl));
      const newXtreamMovieUrlSet   = new Set(newXtreamMovies.map((m) => m.streamUrl));

      // ── Smart delete: remove synced items absent from new Xtream data ───
      const [exSyncedCh, exSyncedMv, exSyncedSr] = await Promise.all([
        db.select({ id: channelsTable.id, streamUrl: channelsTable.streamUrl })
          .from(channelsTable).where(and(eq(channelsTable.accountId, account.id), eq(channelsTable.manuallyAdded, false))),
        db.select({ id: moviesTable.id, streamUrl: moviesTable.streamUrl })
          .from(moviesTable).where(and(eq(moviesTable.accountId, account.id), eq(moviesTable.manuallyAdded, false))),
        db.select({ id: seriesTable.id, name: seriesTable.name })
          .from(seriesTable).where(and(eq(seriesTable.accountId, account.id), eq(seriesTable.manuallyAdded, false))),
      ]);

      const stCh = exSyncedCh.filter((c) => !newXtreamChannelUrlSet.has(c.streamUrl)).map((c) => c.id);
      const stMv = exSyncedMv.filter((m) => m.streamUrl && !newXtreamMovieUrlSet.has(m.streamUrl)).map((m) => m.id);
      const stSr = exSyncedSr.filter((s) => !newXtreamSeriesNames.has(s.name)).map((s) => s.id);

      for (let i = 0; i < stCh.length; i += 500) await db.delete(channelsTable).where(inArray(channelsTable.id, stCh.slice(i, i + 500)));
      for (let i = 0; i < stMv.length; i += 500) await db.delete(moviesTable).where(inArray(moviesTable.id, stMv.slice(i, i + 500)));
      for (let i = 0; i < stSr.length; i += 500) await db.delete(seriesTable).where(inArray(seriesTable.id, stSr.slice(i, i + 500)));

      // ── Get all existing URLs to skip duplicates ────────────────────────
      const [allExCh, allExMv, allExSr] = await Promise.all([
        db.select({ streamUrl: channelsTable.streamUrl }).from(channelsTable).where(eq(channelsTable.accountId, account.id)),
        db.select({ streamUrl: moviesTable.streamUrl }).from(moviesTable).where(eq(moviesTable.accountId, account.id)),
        db.select({ name: seriesTable.name }).from(seriesTable).where(eq(seriesTable.accountId, account.id)),
      ]);
      const existingChUrlSet = new Set(allExCh.map((c) => c.streamUrl));
      const existingMvUrlSet = new Set(allExMv.map((m) => m.streamUrl));
      const existingSrNameSet = new Set(allExSr.map((s) => s.name));

      // ── Insert new channels ─────────────────────────────────────────────
      const newChRows = newXtreamChannels.filter((c) => !existingChUrlSet.has(c.streamUrl));
      for (let i = 0; i < newChRows.length; i += 500) await db.insert(channelsTable).values(newChRows.slice(i, i + 500));
      channelCount = newChRows.length;

      // ── Insert new movies ───────────────────────────────────────────────
      const newMvRows = newXtreamMovies.filter((m) => !existingMvUrlSet.has(m.streamUrl));
      for (let i = 0; i < newMvRows.length; i += 500) await db.insert(moviesTable).values(newMvRows.slice(i, i + 500));
      movieCount = newMvRows.length;

      // ── Insert new series ───────────────────────────────────────────────
      if (seriesStreams.status === "fulfilled" && Array.isArray(seriesStreams.value)) {
        for (const s of seriesStreams.value.slice(0, 500)) {
          const seriesName = String(s.name ?? "Unknown");
          if (existingSrNameSet.has(seriesName)) continue;
          const [inserted] = await db.insert(seriesTable).values({
            accountId: account.id,
            name: seriesName,
            category: s.category_name ? String(s.category_name) : null,
            posterUrl: s.cover ? String(s.cover) : null,
            description: s.plot ? String(s.plot) : null,
            releaseDate: s.releaseDate ? String(s.releaseDate) : null,
          }).returning();
          try {
            const infoResp = await fetch(`${base}&action=get_series_info&series_id=${s.series_id}`, { signal: AbortSignal.timeout(10000) });
            const info = await infoResp.json() as Record<string, unknown>;
            if (info?.episodes && typeof info.episodes === "object") {
              for (const [seasonNumStr, eps] of Object.entries(info.episodes as Record<string, unknown>)) {
                const seasonNum = Number(seasonNumStr);
                const [season] = await db.insert(seasonsTable).values({ seriesId: inserted.id, seasonNum, name: `Season ${seasonNum}` }).returning();
                if (Array.isArray(eps)) {
                  for (const ep of eps as Record<string, unknown>[]) {
                    await db.insert(episodesTable).values({
                      seasonId: season.id,
                      episodeNum: Number(ep.episode_num ?? 1),
                      name: ep.title ? String(ep.title) : null,
                      streamUrl: `${account.serverUrl}/series/${account.username}/${account.password}/${ep.id}.mp4`,
                      durationSeconds: ep.duration ? Number(String(ep.duration).split(":").reduce((acc, t, i, a) => acc + Number(t) * Math.pow(60, a.length - 1 - i), 0)) : null,
                      airDate: ep.added ? String(ep.added) : null,
                    });
                  }
                }
              }
            }
          } catch {
            // skip if series info fails
          }
          seriesCount++;
        }
      }
    } else {
      res.status(400).json({ error: "Account type not supported or missing credentials" });
      return;
    }
  } catch (err) {
    req.log.error({ err }, "Sync failed");
    res.status(400).json({ error: "Failed to sync playlist. Check your URL or credentials." });
    return;
  }

  // Use actual DB counts to avoid discrepancies from deduplication or partial failures
  const [dbChannelCount, dbMovieCount, dbSeriesCount] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(channelsTable).where(eq(channelsTable.accountId, account.id)),
    db.select({ count: sql<number>`count(*)` }).from(moviesTable).where(eq(moviesTable.accountId, account.id)),
    db.select({ count: sql<number>`count(*)` }).from(seriesTable).where(eq(seriesTable.accountId, account.id)),
  ]);
  channelCount = Number(dbChannelCount[0]?.count ?? 0);
  movieCount   = Number(dbMovieCount[0]?.count ?? 0);
  seriesCount  = Number(dbSeriesCount[0]?.count ?? 0);

  await db
    .update(accountsTable)
    .set({ channelCount, movieCount, seriesCount, lastSyncedAt: new Date() })
    .where(eq(accountsTable.id, account.id));

  res.json({ channelCount, movieCount, seriesCount, message: "Sync complete" });
});

// ── M3U parser ─────────────────────────────────────────────────────────────
interface M3UEntry {
  name: string;
  group?: string;
  logo?: string;
  streamUrl?: string;
}

function parseM3U(text: string): M3UEntry[] {
  const lines = text.split("\n").map((l) => l.trim());
  const entries: M3UEntry[] = [];
  let current: Partial<M3UEntry> = {};

  for (const line of lines) {
    if (line.startsWith("#EXTINF:")) {
      current = {};
      const nameMatch = line.match(/,(.+)$/);
      if (nameMatch) current.name = nameMatch[1].trim();
      const groupMatch = line.match(/group-title="([^"]*)"/);
      if (groupMatch) current.group = groupMatch[1];
      const logoMatch = line.match(/tvg-logo="([^"]*)"/);
      if (logoMatch) current.logo = logoMatch[1];
    } else if (line && !line.startsWith("#") && current.name) {
      current.streamUrl = line;
      entries.push(current as M3UEntry);
      current = {};
    }
  }
  return entries;
}

export default router;
