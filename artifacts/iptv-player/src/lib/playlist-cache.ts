/**
 * playlist-cache.ts
 * localStorage-first cache for accounts/playlists.
 * Data is written here immediately on every mutation,
 * and used as initialData for the React Query list so the
 * UI renders instantly on page load.
 */

const CACHE_KEY = "iptv_accounts_cache";

export interface CachedAccount {
  id: number;
  name: string;
  type: string;
  url?: string | null;
  serverUrl?: string | null;
  username?: string | null;
  lastSyncedAt?: string | null;
  channelCount?: number;
  movieCount?: number;
  seriesCount?: number;
  isLocked: boolean;
  isHidden: boolean;
  createdAt: string;
}

/** Read all cached accounts. Returns [] if nothing stored or on parse error. */
export function getCachedAccounts(): CachedAccount[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as CachedAccount[];
  } catch {
    return [];
  }
}

/** Overwrite the entire cache with a fresh server list. */
export function setCachedAccounts(accounts: CachedAccount[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(accounts));
  } catch {
    // ignore QuotaExceededError
  }
}

/** Insert or update a single account in the cache. */
export function upsertCachedAccount(account: CachedAccount): void {
  const list = getCachedAccounts();
  const idx  = list.findIndex((a) => a.id === account.id);
  if (idx >= 0) list[idx] = account;
  else list.push(account);
  setCachedAccounts(list);
}

/** Partially update a cached account (e.g. after lock/hide toggle). */
export function patchCachedAccount(id: number, patch: Partial<CachedAccount>): void {
  const list = getCachedAccounts();
  const idx  = list.findIndex((a) => a.id === id);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...patch };
    setCachedAccounts(list);
  }
}

/** Remove an account from the cache after deletion. */
export function removeCachedAccount(id: number): void {
  setCachedAccounts(getCachedAccounts().filter((a) => a.id !== id));
}
