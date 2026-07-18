import { Router } from "express";
import { db } from "@workspace/db";
import { settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { UpdateSettingsBody } from "@workspace/api-zod";

const router = Router();

const DEFAULTS: Record<string, string> = {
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
    hasLockPin: !!map.lockPin,
    hasHidePin: !!map.hidePin,
    appLockEnabled: map.appLockEnabled === "true",
  };
}

async function upsertSetting(key: string, value: string) {
  const existing = await db.select().from(settingsTable).where(eq(settingsTable.key, key));
  if (existing.length > 0) {
    await db.update(settingsTable).set({ value }).where(eq(settingsTable.key, key));
  } else {
    await db.insert(settingsTable).values({ key, value });
  }
}

async function deleteSetting(key: string) {
  await db.delete(settingsTable).where(eq(settingsTable.key, key));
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
  const data = parsed.data as Record<string, unknown>;

  const stringFields = ["theme", "language", "defaultQuality", "subtitleLanguage", "bufferSize"];
  const boolFields = ["autoPlay", "hardwareAcceleration", "appLockEnabled"];

  for (const field of stringFields) {
    if (data[field] !== undefined) await upsertSetting(field, data[field] as string);
  }
  for (const field of boolFields) {
    if (data[field] !== undefined) await upsertSetting(field, String(data[field]));
  }

  // lockPin and hidePin: null = remove, string = set
  if ("lockPin" in data) {
    if (data.lockPin === null || data.lockPin === "") {
      await deleteSetting("lockPin");
    } else if (typeof data.lockPin === "string") {
      await upsertSetting("lockPin", data.lockPin);
    }
  }
  if ("hidePin" in data) {
    if (data.hidePin === null || data.hidePin === "") {
      await deleteSetting("hidePin");
    } else if (typeof data.hidePin === "string") {
      await upsertSetting("hidePin", data.hidePin);
    }
  }

  res.json(await getAllSettings());
});

// POST /settings/verify-pin
router.post("/settings/verify-pin", async (req, res) => {
  const body = req.body as Record<string, unknown>;
  const type = body.type;
  const pin = body.pin;
  if ((type !== "lock" && type !== "hide") || typeof pin !== "string" || pin.length < 1) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }
  const key = type === "lock" ? "lockPin" : "hidePin";

  const [row] = await db.select().from(settingsTable).where(eq(settingsTable.key, key));
  if (!row) {
    res.json({ valid: false });
    return;
  }
  res.json({ valid: row.value === pin });
});

export default router;
