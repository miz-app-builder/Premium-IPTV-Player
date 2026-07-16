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

---

## 🔴 Critical Tasks (সবচেয়ে জরুরি)

- [ ] **TASK-01** — Channel card থেকে Player-এ navigate করা (Live TV page-এ channel click করলে player খুলবে stream URL সহ)
- [ ] **TASK-02** — Movie card থেকে Player-এ navigate করা (Movies page-এ movie click করলে player খুলবে)
- [ ] **TASK-03** — Movie Detail Page বানানো (movie info, description, play button, related movies)
- [ ] **TASK-04** — Series Detail Page বানানো (series click করলে seasons দেখাবে)
- [ ] **TASK-05** — Episode List Page বানানো (season select করলে episodes দেখাবে, episode click করলে player খুলবে)
- [ ] **TASK-06** — Add Playlist Dialog বানানো (M3U URL এবং Xtream Codes form সহ — এখন Add Playlist button আছে কিন্তু dialog নেই)
- [ ] **TASK-07** — Home page-এ "Continue Watching" section যোগ করা (watch progress থেকে resume items দেখানো)
- [ ] **TASK-08** — Home page-এ "Recently Added" / "Trending" section যোগ করা (channels/movies/series scroll row)

---

## 🟡 Important Tasks (গুরুত্বপূর্ণ)

- [ ] **TASK-09** — Player-এ Playback Speed control যোগ করা (0.5x, 1x, 1.5x, 2x)
- [ ] **TASK-10** — Player-এ Sleep Timer যোগ করা (15min, 30min, 60min, end of episode)
- [ ] **TASK-11** — Player-এ Audio Track selector যোগ করা (multiple audio tracks)
- [ ] **TASK-12** — Player-এ Quality Selector যোগ করা (Auto/HD/SD)
- [ ] **TASK-13** — Player-এ Aspect Ratio control যোগ করা (16:9, 4:3, Stretch, Fit)
- [ ] **TASK-14** — Player-এ error recovery / auto-reconnect যোগ করা (stream বন্ধ হলে retry)
- [ ] **TASK-15** — Watch History page বানানো (সব watched items list, clear history option)
- [ ] **TASK-16** — Search page-এ search history যোগ করা (recent searches দেখানো)
- [ ] **TASK-17** — Skeleton loading UI যোগ করা সব page-এ (data load হওয়ার সময় placeholder)
- [ ] **TASK-18** — Series/Movie thumbnail image proxy করা (403 error fix — cross-origin image block সমস্যা)
- [ ] **TASK-19** — Playlists page-এ account delete/edit option যোগ করা
- [ ] **TASK-20** — Player-এ Next/Previous channel navigate করা (Live TV-তে up/down channel switch)
- [ ] **TASK-21** — Live TV page-এ "Recently Watched" channels section যোগ করা

---

## 🟢 Nice to Have Tasks (পরে করা যাবে)

- [ ] **TASK-22** — EPG (Electronic Program Guide) — Live TV-তে current/next program info দেখানো
- [ ] **TASK-23** — Mini Player / Picture-in-Picture (PiP) mode
- [ ] **TASK-24** — Subtitle/Caption track selector player-এ
- [ ] **TASK-25** — Buffer size settings (Settings page-এ)
- [ ] **TASK-26** — Cache Manager (Settings page-এ — clear image/data cache)
- [ ] **TASK-27** — About / Privacy / Terms / Licenses page (Settings-এর নিচে)
- [ ] **TASK-28** — Keyboard shortcut support (Space = play/pause, Arrow = seek, F = fullscreen)
- [ ] **TASK-29** — Playlist import from local file (file picker দিয়ে M3U file upload)
- [ ] **TASK-30** — Settings page-এ Subtitle Style settings (font size, color, background)
- [ ] **TASK-31** — Home page-এ animated hero banner (auto-rotating featured content)
- [ ] **TASK-32** — Dark/Light theme properly সব page-এ apply করা (theme switch test)
- [ ] **TASK-33** — Mobile responsive layout improve করা (sidebar collapse on small screen)

---

## ✅ Completed Tasks

_(completed tasks এখানে move করা হবে)_

---

**Total:** 33 tasks  
**Critical:** 8  
**Important:** 13  
**Nice to Have:** 12  
**Completed:** 0
