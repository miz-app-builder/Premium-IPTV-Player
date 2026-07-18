import { Router } from "express";
import { db } from "@workspace/db";
import { categoriesTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

// Default categories seeded on first request
const DEFAULT_CATEGORIES = [
  // Channel groups
  { name: "News",          type: "channel", color: "#ef4444", isDefault: 1 },
  { name: "Sports",        type: "channel", color: "#3b82f6", isDefault: 1 },
  { name: "Entertainment", type: "channel", color: "#a855f7", isDefault: 1 },
  { name: "Kids",          type: "channel", color: "#f59e0b", isDefault: 1 },
  { name: "Documentary",   type: "channel", color: "#10b981", isDefault: 1 },
  { name: "Music",         type: "channel", color: "#ec4899", isDefault: 1 },
  { name: "Bangla",        type: "channel", color: "#22c55e", isDefault: 1 },
  // Movie / Series genres
  { name: "Action",        type: "movie",   color: "#ef4444", isDefault: 1 },
  { name: "Comedy",        type: "movie",   color: "#f59e0b", isDefault: 1 },
  { name: "Drama",         type: "movie",   color: "#6366f1", isDefault: 1 },
  { name: "Thriller",      type: "movie",   color: "#8b5cf6", isDefault: 1 },
  { name: "Horror",        type: "movie",   color: "#dc2626", isDefault: 1 },
  { name: "Romance",       type: "movie",   color: "#ec4899", isDefault: 1 },
  { name: "Sci-Fi",        type: "movie",   color: "#06b6d4", isDefault: 1 },
  { name: "Animation",     type: "movie",   color: "#10b981", isDefault: 1 },
  { name: "Bangla",        type: "movie",   color: "#22c55e", isDefault: 1 },
  // Series (same set, different type tag)
  { name: "Action",        type: "series",  color: "#ef4444", isDefault: 1 },
  { name: "Comedy",        type: "series",  color: "#f59e0b", isDefault: 1 },
  { name: "Drama",         type: "series",  color: "#6366f1", isDefault: 1 },
  { name: "Thriller",      type: "series",  color: "#8b5cf6", isDefault: 1 },
  { name: "Sci-Fi",        type: "series",  color: "#06b6d4", isDefault: 1 },
  { name: "Animation",     type: "series",  color: "#10b981", isDefault: 1 },
  { name: "Bangla",        type: "series",  color: "#22c55e", isDefault: 1 },
];

let seeded = false;
async function ensureDefaults() {
  if (seeded) return;
  const existing = await db.select().from(categoriesTable);
  if (existing.length === 0) {
    await db.insert(categoriesTable).values(
      DEFAULT_CATEGORIES.map(c => ({ ...c, isDefault: c.isDefault }))
    );
  }
  seeded = true;
}

// GET /categories?type=channel|movie|series|all
router.get("/categories", async (req, res) => {
  await ensureDefaults();
  const type = req.query.type as string | undefined;
  const rows = type && type !== "all"
    ? await db.select().from(categoriesTable).where(eq(categoriesTable.type, type))
    : await db.select().from(categoriesTable);
  res.json(rows.sort((a, b) => {
    if (a.isDefault && !b.isDefault) return -1;
    if (!a.isDefault && b.isDefault) return 1;
    return a.name.localeCompare(b.name);
  }));
});

// POST /categories
router.post("/categories", async (req, res) => {
  await ensureDefaults();
  const { name, type, color } = req.body as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim()) {
    res.status(400).json({ error: "Name is required" });
    return;
  }
  const validTypes = ["channel", "movie", "series", "all"];
  const catType = validTypes.includes(type as string) ? (type as string) : "all";
  const [row] = await db
    .insert(categoriesTable)
    .values({ name: name.trim(), type: catType, color: typeof color === "string" ? color : null, isDefault: 0 })
    .returning();
  res.status(201).json(row);
});

// PATCH /categories/:id
router.patch("/categories/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const { name, color } = req.body as Record<string, unknown>;
  const updates: Record<string, unknown> = {};
  if (typeof name === "string" && name.trim()) updates.name = name.trim();
  if (color !== undefined) updates.color = typeof color === "string" ? color : null;
  if (Object.keys(updates).length === 0) { res.status(400).json({ error: "Nothing to update" }); return; }
  const [row] = await db.update(categoriesTable).set(updates as any).where(eq(categoriesTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "Not found" }); return; }
  res.json(row);
});

// DELETE /categories/:id
router.delete("/categories/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  await db.delete(categoriesTable).where(eq(categoriesTable.id, id));
  res.status(204).end();
});

export default router;
