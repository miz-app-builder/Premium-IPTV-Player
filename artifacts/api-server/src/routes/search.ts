import { Router } from "express";
import { db } from "@workspace/db";
import { channelsTable, moviesTable, seriesTable, accountsTable } from "@workspace/db";
import { eq, ilike, and, sql } from "drizzle-orm";
import { GlobalSearchQueryParams } from "@workspace/api-zod";

const router = Router();

async function getHiddenAccountIds(): Promise<number[]> {
  const rows = await db.select({ id: accountsTable.id }).from(accountsTable).where(eq(accountsTable.isHidden, true));
  return rows.map((r) => r.id);
}

// GET /search
router.get("/search", async (req, res) => {
  const parsed = GlobalSearchQueryParams.safeParse({
    q: req.query.q,
    type: req.query.type ?? "all",
    accountId: req.query.accountId ? Number(req.query.accountId) : undefined,
    limit: req.query.limit ? Number(req.query.limit) : 20,
  });
  if (!parsed.success) { res.status(400).json({ error: "Invalid params" }); return; }
  const { q, type, accountId, limit } = parsed.data;
  const perType = Math.ceil((limit ?? 20) / (type === "all" ? 3 : 1));

  const hiddenIds = await getHiddenAccountIds();
  const hiddenCondition = (table: any) =>
    hiddenIds.length > 0
      ? sql`${table.accountId} NOT IN (${sql.join(hiddenIds.map((id: number) => sql`${id}`), sql`, `)})`
      : null;

  const results: Array<{ type: "channel" | "movie" | "series"; id: number; name: string; posterUrl: string | null; category: string | null }> = [];

  if (type === "all" || type === "channel") {
    const conditions: any[] = [ilike(channelsTable.name, `%${q}%`)];
    const hc = hiddenCondition(channelsTable);
    if (hc) conditions.push(hc);
    if (accountId) conditions.push(eq(channelsTable.accountId, accountId));
    const rows = await db.select().from(channelsTable).where(and(...conditions)).limit(perType);
    results.push(...rows.map((c) => ({ type: "channel" as const, id: c.id, name: c.name, posterUrl: c.logoUrl, category: c.groupTitle, streamUrl: c.streamUrl })));
  }

  if (type === "all" || type === "movie") {
    const conditions: any[] = [ilike(moviesTable.name, `%${q}%`)];
    const hc = hiddenCondition(moviesTable);
    if (hc) conditions.push(hc);
    if (accountId) conditions.push(eq(moviesTable.accountId, accountId));
    const rows = await db.select().from(moviesTable).where(and(...conditions)).limit(perType);
    results.push(...rows.map((m) => ({ type: "movie" as const, id: m.id, name: m.name, posterUrl: m.posterUrl, category: m.category })));
  }

  if (type === "all" || type === "series") {
    const conditions: any[] = [ilike(seriesTable.name, `%${q}%`)];
    const hc = hiddenCondition(seriesTable);
    if (hc) conditions.push(hc);
    if (accountId) conditions.push(eq(seriesTable.accountId, accountId));
    const rows = await db.select().from(seriesTable).where(and(...conditions)).limit(perType);
    results.push(...rows.map((s) => ({ type: "series" as const, id: s.id, name: s.name, posterUrl: s.posterUrl, category: s.category })));
  }

  res.json({ results, total: results.length });
});

export default router;
