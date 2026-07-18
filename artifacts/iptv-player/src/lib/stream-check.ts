// ─── Stream Health Check Utility ─────────────────────────────────────────────
// Probes stream URLs after playlist add/sync and stores results in localStorage.
// ItemRow reads these results to show accurate play-status dots.

export type StreamItemType = "channel" | "movie" | "series";
export type StreamStatus   = "ok" | "error" | "untested";

// ── localStorage helpers ──────────────────────────────────────────────────────
function okKey (t: StreamItemType, id: number) { return `stream_ok_${t}_${id}`; }
function errKey(t: StreamItemType, id: number) { return `stream_err_${t}_${id}`; }

export function getStreamStatus(itemType: StreamItemType, id: number): StreamStatus {
  if (itemType === "series") return "untested";
  if (localStorage.getItem(okKey(itemType, id)))  return "ok";
  if (localStorage.getItem(errKey(itemType, id))) return "error";
  return "untested";
}

export function markOk(itemType: StreamItemType, id: number) {
  localStorage.setItem(okKey(itemType, id), Date.now().toString());
  localStorage.removeItem(errKey(itemType, id));
}

export function markError(itemType: StreamItemType, id: number) {
  localStorage.setItem(errKey(itemType, id), Date.now().toString());
  localStorage.removeItem(okKey(itemType, id));
}

// ── Event: notify ItemRows to re-read localStorage ────────────────────────────
export const STREAM_CHECKS_UPDATED = "stream-checks-updated";

function notifyUpdated() {
  window.dispatchEvent(new Event(STREAM_CHECKS_UPDATED));
}

// ── URL probe ─────────────────────────────────────────────────────────────────
const PROBE_TIMEOUT_MS = 5000;
const BATCH_SIZE       = 8;

async function probeUrl(url: string): Promise<boolean> {
  try {
    // no-cors: resolves (opaque) if server responds, throws on network error/timeout
    await fetch(url, {
      method: "GET",
      mode: "no-cors",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    return true;
  } catch {
    return false;
  }
}

export type CheckableItem = { id: number; streamUrl?: string | null };

async function checkOne(itemType: StreamItemType, item: CheckableItem): Promise<void> {
  const url = item.streamUrl;

  if (!url) { markError(itemType, item.id); return; }

  const lower = url.toLowerCase();

  // YouTube — always playable, no probe needed
  if (lower.includes("youtube.com/") || lower.includes("youtu.be/")) {
    markOk(itemType, item.id); return;
  }

  // FTP — never playable in browser
  if (lower.startsWith("ftp://")) {
    markError(itemType, item.id); return;
  }

  // Unknown/empty scheme
  if (!lower.startsWith("http://") && !lower.startsWith("https://")) {
    markError(itemType, item.id); return;
  }

  // Network probe
  const ok = await probeUrl(url);
  if (ok) markOk(itemType, item.id);
  else    markError(itemType, item.id);
}

/**
 * Run stream health checks on a list of items.
 * force=false → skip already-checked items (first-time / on page load)
 * force=true  → re-check everything (after sync — streams may have changed)
 */
export async function runStreamChecks(
  itemType: StreamItemType,
  items: CheckableItem[],
  { force = false }: { force?: boolean } = {},
): Promise<void> {
  if (itemType === "series") return; // series go to detail page, not directly played

  const toCheck = force
    ? items
    : items.filter(item => getStreamStatus(itemType, item.id) === "untested");

  if (toCheck.length === 0) return;

  for (let i = 0; i < toCheck.length; i += BATCH_SIZE) {
    const batch = toCheck.slice(i, i + BATCH_SIZE);
    await Promise.all(batch.map(item => checkOne(itemType, item)));
    notifyUpdated();
  }
}

/**
 * Fetch all channels + movies for an account via the API, then probe them.
 * Called from playlists page after sync or add completes.
 */
export async function checkAccountStreams(
  accountId: number,
  { force = false }: { force?: boolean } = {},
): Promise<void> {
  const [chData, movData] = await Promise.all([
    fetch(`/api/channels?accountId=${accountId}&limit=9999&offset=0`)
      .then(r => r.json()).catch(() => ({ items: [] })),
    fetch(`/api/movies?accountId=${accountId}&limit=9999&offset=0`)
      .then(r => r.json()).catch(() => ({ items: [] })),
  ]);

  // Run channel and movie checks concurrently
  await Promise.all([
    runStreamChecks("channel", chData.items ?? [], { force }),
    runStreamChecks("movie",   movData.items ?? [],  { force }),
  ]);
}
