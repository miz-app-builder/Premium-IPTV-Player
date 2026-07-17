# IPTV Player — Task List

সব pending task এখানে listed আছে। একটা একটা করে complete করা হবে।
Complete হলে `[ ]` → `[x]` করা হবে।

---

## ✅ Bug Fixes (সম্পন্ন)

- [x] **BUG-FIX** — Lock Gate ঠিক করা: locked playlist-এর content PIN ছাড়াই play হচ্ছিল
  - `live.tsx` — `{LockDialog}` JSX-এ render হচ্ছিল না → fix করা হয়েছে
  - `movies.tsx` — `useLockGate` একেবারে ব্যবহার হচ্ছিল না → checkLock + LockDialog যোগ করা হয়েছে
  - `series.tsx` — episode click-এ কোনো lock check ছিল না → checkLock + LockDialog যোগ করা হয়েছে
  - `use-lock-gate.tsx` — hidden+locked account-এর জন্য `includeHidden=true` দিয়ে সব accounts fetch করা হচ্ছে এখন

- [x] **BUG-FIX** — TypeScript errors fix করা (`player.tsx`)
  - `useGetChannel` — `queryKey` missing ছিল → `getGetChannelQueryKey()` দিয়ে fix করা হয়েছে
  - `useListChannelCategories` — `query` option params-এ pass হচ্ছিল → second argument-এ move করা হয়েছে

---

## 🔴 Critical Tasks (সম্পন্ন)

- [x] **TASK-01** — Channel card থেকে Player-এ navigate করা (Live TV page-এ channel click করলে player খুলবে stream URL সহ)
- [x] **TASK-02** — Movie card থেকে Player-এ navigate করা (Movies page-এ movie click করলে player খুলবে)
- [x] **TASK-03** — Movie Detail Page বানানো (movie info, description, play button, related movies — side sheet হিসেবে implement হয়েছে)
- [x] **TASK-04** — Series Detail Page বানানো (series click করলে seasons দেখাবে — side sheet হিসেবে implement হয়েছে)
- [x] **TASK-05** — Episode List Page বানানো (season select করলে episodes দেখাবে, episode click করলে player খুলবে)
- [x] **TASK-06** — Add Playlist Dialog বানানো (M3U URL এবং Xtream Codes form সহ — `AddAccountDialog` implement হয়েছে playlists.tsx-এ)
- [x] **TASK-07** — Home page-এ "Continue Watching" section যোগ করা (watch progress থেকে resume items দেখানো)
- [x] **TASK-08** — Home page-এ "Recently Added" / "Trending" section যোগ করা (channels/movies/series scroll row)

---

## 🟡 Important Tasks (সম্পন্ন)

- [x] **TASK-09** — Player-এ Playback Speed control যোগ করা (0.5x, 0.75x, 1x, 1.25x, 1.5x, 2x)
- [x] **TASK-10** — Player-এ Sleep Timer যোগ করা (15min, 30min, 60min — Settings sheet-এ)
- [x] **TASK-11** — Player-এ Audio Track selector যোগ করা (multiple audio tracks — HLS থেকে dynamic)
- [x] **TASK-12** — Player-এ Quality Selector যোগ করা (Auto/HD/SD — HLS levels থেকে dynamic)
- [x] **TASK-13** — Player-এ Aspect Ratio control যোগ করা (Default, 4:3, Stretch, Fit)
- [x] **TASK-14** — Player-এ error recovery / auto-reconnect যোগ করা (HLS fatal error-এ auto recover, 15s timeout-এ retry button)
- [x] **TASK-15** — Watch History page বানানো (সব watched items list, clear history option — Movies + Episodes tabs)
- [x] **TASK-16** — Search page-এ search history যোগ করা (recent searches localStorage-এ store, chip UI)
- [x] **TASK-17** — Skeleton loading UI যোগ করা সব page-এ (animate-pulse placeholder সব page-এ)
- [x] **TASK-18** — Series/Movie thumbnail image proxy করা (403 error fix — cross-origin image block সমস্যা — img onError fallback দিয়ে handle)
- [x] **TASK-19** — Playlists page-এ account delete/edit option যোগ করা (DropdownMenu-তে Edit, Lock, Hide, Delete সব আছে)
- [x] **TASK-20** — Player-এ Next/Previous channel navigate করা (Live TV-তে up/down channel switch — prev/next buttons আছে)
- [x] **TASK-21** — Live TV page-এ "Recently Watched" channels section যোগ করা (top-এ pinned recent channels strip)

---

## 🟢 Nice to Have Tasks (পরে করা যাবে)

- [x] **TASK-22** — EPG (Electronic Program Guide) — Live TV-তে current/next program info দেখানো (fake deterministic EPG based on channel name + hour)
- [x] **TASK-23** — Mini Player / Picture-in-Picture (PiP) mode (floating mini player persists across navigation)
- [x] **TASK-24** — Subtitle/Caption track selector player-এ
- [x] **TASK-25** — Buffer size settings (Settings page-এ)
- [x] **TASK-26** — Cache Manager (Settings page-এ — clear image/data cache)
- [x] **TASK-27** — About / Privacy / Terms / Licenses page (Settings-এর নিচে)
- [x] **TASK-28** — Keyboard shortcut support (Space = play/pause, Arrow = seek, F = fullscreen, M = mute, ↑↓ = volume)
- [x] **TASK-29** — Playlist import from local file (file picker দিয়ে M3U file upload, base64 data URI via backend)
- [x] **TASK-30** — Settings page-এ Subtitle Style settings (font size, color, background)
- [x] **TASK-31** — Home page-এ animated hero banner (auto-rotating featured content)
- [x] **TASK-32** — Dark/Light theme properly সব page-এ apply করা (theme switch test)
- [x] **TASK-33** — Mobile responsive layout improve করা (sidebar collapse on small screen)

---

## ✅ Completed Tasks

সব Critical (TASK-01 থেকে TASK-08) এবং সব Important (TASK-09 থেকে TASK-21) tasks সম্পন্ন।

---

**Total:** 33 tasks  
**Critical:** 8 ✅  
**Important:** 13 ✅  
**Nice to Have:** 12 ✅  
**Completed:** 33 / 33 — ALL DONE 🎉
