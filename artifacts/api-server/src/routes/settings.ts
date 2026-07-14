import { Router } from "express";
import { db } from "@workspace/db";
import { settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { UpdateSettingsBody } from "@workspace/api-zod";

const router = Router();

const DEFAULTS = {
  theme: "dark",
  language: "en",
  autoPlay: "true",
  hardwareAcceleration: "true",
  defaultQuality: "auto",
  subtitleLanguage: "en",
  bufferSize: "medium",
};

async function getAllSettings() {
  const rows = await db.select().from(settingsTable);
  const map: Record<string, string> = { ...DEFAULTS };
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return {
    theme: map.theme as "dark" | "light" | "system",
    language: map.language,
    autoPlay: map.autoPlay === "true",
    hardwareAcceleration: map.hardwareAcceleration === "true",
    defaultQuality: map.defaultQuality as "auto" | "1080p" | "720p" | "480p" | "360p",
    subtitleLanguage: map.subtitleLanguage,
    bufferSize: map.bufferSize as "small" | "medium" | "large",
  };
}

// GET /settings
router.get("/settings", async (_req, res) => {
  res.json(await getAllSettings());
});

// PUT /settings
router.put("/settings", async (req, res) => {
  const parsed = UpdateSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }
  const data = parsed.data;

  const updates: Array<{ key: string; value: string }> = [];
  if (data.theme !== undefined) updates.push({ key: "theme", value: data.theme });
  if (data.language !== undefined) updates.push({ key: "language", value: data.language });
  if (data.autoPlay !== undefined) updates.push({ key: "autoPlay", value: String(data.autoPlay) });
  if (data.hardwareAcceleration !== undefined) updates.push({ key: "hardwareAcceleration", value: String(data.hardwareAcceleration) });
  if (data.defaultQuality !== undefined) updates.push({ key: "defaultQuality", value: data.defaultQuality });
  if (data.subtitleLanguage !== undefined) updates.push({ key: "subtitleLanguage", value: data.subtitleLanguage });
  if (data.bufferSize !== undefined) updates.push({ key: "bufferSize", value: data.bufferSize });

  for (const { key, value } of updates) {
    const existing = await db.select().from(settingsTable).where(eq(settingsTable.key, key));
    if (existing.length > 0) {
      await db.update(settingsTable).set({ value }).where(eq(settingsTable.key, key));
    } else {
      await db.insert(settingsTable).values({ key, value });
    }
  }

  res.json(await getAllSettings());
});

export default router;
