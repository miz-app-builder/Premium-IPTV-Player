import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { useLocation } from "wouter";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import {
  listChannels,
  useListChannelCategories,
  useAddFavorite,
  useRemoveFavorite,
} from "@workspace/api-client-react";
import { useLockGate } from "@/hooks/use-lock-gate";
import { Search, Tv, Heart, Play, ChevronDown, X, LayoutGrid, List, Loader2, Clock, Radio } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";

const PAGE_SIZE = 200;
const RECENT_CHANNELS_KEY = "recentChannels";
const MAX_RECENT_CHANNELS = 10;

interface RecentChannelEntry {
  id: number;
  name: string;
  streamUrl: string;
  accountId?: number;
  logoUrl?: string | null;
}

function loadRecentChannels(): RecentChannelEntry[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_CHANNELS_KEY) ?? "[]");
  } catch {
    return [];
  }
}

function saveRecentChannel(channel: RecentChannelEntry) {
  const existing = loadRecentChannels();
  const filtered = existing.filter(c => c.id !== channel.id);
  const updated = [channel, ...filtered].slice(0, MAX_RECENT_CHANNELS);
  localStorage.setItem(RECENT_CHANNELS_KEY, JSON.stringify(updated));
}

const EPG_PROGRAMS = [
  'Morning Show', 'News Hour', 'Sports Live', 'Documentary',
  'Drama Series', 'Evening Report', 'Prime Time', 'Late Night',
  'Talk Show', 'Movie of the Week', 'Live Event', 'Kids Programming',
  'Weather Update', 'Business News', 'Entertainment Tonight'
];

function getEpgProgram(channelName: string, hourOffset: number = 0): string {
  const currentHour = new Date().getHours();
  const seedString = channelName + (currentHour + hourOffset).toString();
  let hash = 0;
  for (let i = 0; i < seedString.length; i++) {
    hash = seedString.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % EPG_PROGRAMS.length;
  return EPG_PROGRAMS[index];
}

function getTimeSlot(hourOffset: number = 0): string {
  const now = new Date();
  let startHour = (now.getHours() + hourOffset) % 24;
  if (startHour < 0) startHour += 24;
  const endHour = (startHour + 1) % 24;

  const formatHour = (h: number) => h.toString().padStart(2, '0') + ':00';
  return `${formatHour(startHour)} - ${formatHour(endHour)}`;
}

export default function LivePage() {
  const [, navigate] = useLocation();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>(undefined);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileView, setMobileView] = useState<"grid" | "list">("grid");
  const [recentChannels, setRecentChannels] = useState<RecentChannelEntry[]>(() => loadRecentChannels());
  const { checkLock, LockDialog } = useLockGate();
  const sentinelRef = useRef<HTMLDivElement>(null);

  // JS-based breakpoint — reliable unlike Tailwind v4 md: classes
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  // Debounce search → server query fires 400ms after user stops typing
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  const { data: categoriesData } = useListChannelCategories();

  // ── Infinite query — each page is 200 channels ──────────────────────────────
  const {
    data: channelsInfinite,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useInfiniteQuery({
    queryKey: ["channels-infinite", selectedCategory, debouncedSearch, showFavoritesOnly],
    queryFn: ({ pageParam }) =>
      listChannels({
        category: selectedCategory,
        search: debouncedSearch || undefined,
        favoritesOnly: showFavoritesOnly || undefined,
        limit: PAGE_SIZE,
        offset: pageParam as number,
      }),
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((sum, p) => sum + p.items.length, 0);
      const total = (lastPage as any).total ?? 0;
      return loaded < total ? loaded : undefined;
    },
    initialPageParam: 0,
  });

  // Flat list of all loaded channels across pages
  const displayedChannels = useMemo(
    () => channelsInfinite?.pages.flatMap(p => p.items) ?? [],
    [channelsInfinite],
  );

  const totalCount: number = (channelsInfinite?.pages[0] as any)?.total ?? 0;

  // ── Intersection Observer — trigger next page load ───────────────────────────
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const addFavorite = useAddFavorite({
    mutation: {
      onSuccess: () => {
        refetch();
        toast({ title: "Added to favorites" });
      }
    }
  });

  const removeFavorite = useRemoveFavorite({
    mutation: {
      onSuccess: () => {
        refetch();
        toast({ title: "Removed from favorites" });
      }
    }
  });

  const toggleFavorite = (e: React.MouseEvent, channel: any) => {
    e.preventDefault();
    e.stopPropagation();
    if (channel.isFavorite) {
      removeFavorite.mutate({ id: channel.favoriteId! } as any);
    } else {
      addFavorite.mutate({ data: { itemType: "channel", itemId: channel.id } });
    }
  };

  const toggleMobileSearch = () => {
    if (mobileSearchOpen) { setSearch(""); setDebouncedSearch(""); }
    setMobileSearchOpen(prev => !prev);
  };

  // Save channel playlist to sessionStorage then navigate to player
  const openChannel = useCallback((channelId: number) => {
    const source = displayedChannels.find(c => c.id === channelId);
    if (!source) return;

    // Save to recent channels
    saveRecentChannel({
      id: source.id,
      name: source.name,
      streamUrl: source.streamUrl,
      accountId: (source as any).accountId,
      logoUrl: source.logoUrl ?? null,
    });
    setRecentChannels(loadRecentChannels());

    const doPlay = () => {
      const playlist = displayedChannels.map(ch => ({
        id: ch.id,
        name: ch.name,
        streamUrl: ch.streamUrl,
        logoUrl: ch.logoUrl ?? null,
        type: "channel",
        accountId: (ch as any).accountId,
      }));
      const idx = playlist.findIndex(ch => ch.id === channelId);
      sessionStorage.setItem("channelPlaylist", JSON.stringify({ channels: playlist, currentIndex: idx }));
      navigate(`/player?url=${encodeURIComponent(source.streamUrl)}&title=${encodeURIComponent(source.name)}&type=channel&id=${source.id}`);
    };

    checkLock((source as any).accountId, doPlay);
  }, [displayedChannels, navigate, checkLock]);

  // Open a recent channel by entry (may not be in displayedChannels)
  const openRecentChannel = useCallback((entry: RecentChannelEntry) => {
    // Try to find in loaded channels first
    const found = displayedChannels.find(c => c.id === entry.id);
    if (found) {
      openChannel(found.id);
      return;
    }
    // Fallback: play directly from stored data
    const doPlay = () => {
      sessionStorage.setItem(
        "channelPlaylist",
        JSON.stringify({
          channels: [{
            id: entry.id,
            name: entry.name,
            streamUrl: entry.streamUrl,
            logoUrl: entry.logoUrl ?? null,
            type: "channel",
            accountId: entry.accountId,
          }],
          currentIndex: 0,
        }),
      );
      navigate(`/player?url=${encodeURIComponent(entry.streamUrl)}&title=${encodeURIComponent(entry.name)}&type=channel&id=${entry.id}`);
    };
    checkLock(entry.accountId, doPlay);
  }, [displayedChannels, openChannel, navigate, checkLock]);

  // Whether any filter/search is active
  const isFilterActive = debouncedSearch.length > 0 || !!selectedCategory || showFavoritesOnly;
  const showRecentSection = recentChannels.length > 0 && !isFilterActive;

  // ── Inline style helpers ─────────────────────────────────────────────────────
  const iconBtnStyle = (active: boolean): React.CSSProperties => ({
    flexShrink: 0,
    width: 40,
    height: 40,
    borderRadius: 12,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    border: `1px solid ${active ? "hsl(var(--primary))" : "hsl(var(--border) / 0.5)"}`,
    background: active ? "hsl(var(--primary))" : "hsl(var(--card))",
    color: active ? "hsl(var(--primary-foreground))" : "hsl(var(--muted-foreground))",
    cursor: "pointer",
    transition: "all 0.2s",
    boxShadow: active ? "0 0 12px rgba(225,29,72,0.4)" : "none",
  });

  const gridStyle: React.CSSProperties = isMobile
    ? mobileView === "grid"
      ? { display: "flex", flexWrap: "wrap", gap: 8, paddingBottom: 96 }
      : { display: "flex", flexDirection: "column", gap: 10, paddingBottom: 96 }
    : { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16, paddingBottom: 32 };

  const skeletonStyle: React.CSSProperties = isMobile
    ? mobileView === "grid"
      ? { display: "flex", flexWrap: "wrap", gap: 8 }
      : { display: "flex", flexDirection: "column", gap: 10 }
    : { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 };

  const mobileColStyle: React.CSSProperties = {
    width: "calc(33.333% - 6px)",
    flexShrink: 0,
    flexGrow: 0,
    minWidth: 0,
    boxSizing: "border-box",
  };

  return (
    <div
      style={{ display: "flex", flexDirection: isMobile ? "column" : "row", gap: isMobile ? 16 : 32, width: "100%", minWidth: 0, boxSizing: "border-box" }}
      className="animate-in fade-in duration-500"
    >
      {/* ── Desktop: vertical category sidebar ── */}
      {!isMobile && (
        <div style={{ width: 256, flexShrink: 0, display: "flex", flexDirection: "column" }}>
          <h2 className="text-xl font-bold mb-4 tracking-tight">Categories</h2>
          <ScrollArea className="flex-1 pr-4">
            <div className="space-y-1">
              <button
                onClick={() => setSelectedCategory(undefined)}
                className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors text-sm font-medium flex justify-between items-center ${
                  !selectedCategory ? "bg-primary text-primary-foreground shadow-[0_0_15px_rgba(225,29,72,0.3)]" : "hover:bg-secondary text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>All Channels</span>
              </button>
              {categoriesData?.map(cat => (
                <button
                  key={cat.name}
                  onClick={() => setSelectedCategory(cat.name)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors text-sm font-medium flex justify-between items-center ${
                    selectedCategory === cat.name ? "bg-primary text-primary-foreground shadow-[0_0_15px_rgba(225,29,72,0.3)]" : "hover:bg-secondary text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span className="truncate pr-2">{cat.name || "Uncategorized"}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full shrink-0 ${selectedCategory === cat.name ? "bg-black/20 text-white" : "bg-background text-muted-foreground"}`}>
                    {cat.count}
                  </span>
                </button>
              ))}
            </div>
          </ScrollArea>
        </div>
      )}

      {/* ── Mobile: sticky bar ── */}
      {isMobile && (
        <div
          style={{ position: "sticky", top: 64, zIndex: 40, background: "hsl(var(--background) / 0.95)", backdropFilter: "blur(8px)", borderBottom: "1px solid hsl(var(--border) / 0.3)", paddingTop: 12, paddingBottom: 12 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
              <select
                value={selectedCategory ?? ""}
                onChange={(e) => {
                  setSelectedCategory(e.target.value || undefined);
                  setShowFavoritesOnly(false);
                }}
                style={{
                  width: "100%", height: 40, borderRadius: 12,
                  border: "1px solid hsl(var(--border) / 0.5)",
                  background: "hsl(var(--card))", color: "hsl(var(--foreground))",
                  fontSize: 14, paddingLeft: 12, paddingRight: 32,
                  appearance: "none", cursor: "pointer", outline: "none",
                }}
              >
                <option value="">All Channels</option>
                {categoriesData?.map(cat => (
                  <option key={cat.name} value={cat.name}>{cat.name || "Other"}</option>
                ))}
              </select>
              <ChevronDown style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", width: 16, height: 16, pointerEvents: "none", color: "hsl(var(--muted-foreground))" }} />
            </div>
            <button onClick={() => { setShowFavoritesOnly(prev => !prev); setSelectedCategory(undefined); }} style={iconBtnStyle(showFavoritesOnly)} title="Favorites">
              <Heart style={{ width: 16, height: 16, fill: showFavoritesOnly ? "currentColor" : "none" }} />
            </button>
            <button onClick={toggleMobileSearch} style={iconBtnStyle(mobileSearchOpen)} title="Search">
              {mobileSearchOpen ? <X style={{ width: 16, height: 16 }} /> : <Search style={{ width: 16, height: 16 }} />}
            </button>
            <button onClick={() => setMobileView(v => v === "grid" ? "list" : "grid")} style={iconBtnStyle(false)} title={mobileView === "grid" ? "Switch to list" : "Switch to grid"}>
              {mobileView === "grid"
                ? <List style={{ width: 16, height: 16, color: "hsl(var(--foreground))" }} />
                : <LayoutGrid style={{ width: 16, height: 16, color: "hsl(var(--foreground))" }} />
              }
            </button>
          </div>
          {mobileSearchOpen && (
            <div style={{ position: "relative", marginTop: 8 }}>
              <Search style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", width: 16, height: 16, color: "hsl(var(--muted-foreground))", pointerEvents: "none" }} />
              <Input
                placeholder="Search channels..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="focus-visible:ring-primary"
                style={{ width: "100%", height: 40, paddingLeft: 40, paddingRight: 16, borderRadius: 12, fontSize: 14, background: "hsl(var(--card))", borderColor: "hsl(var(--border) / 0.5)" }}
                autoFocus
              />
            </div>
          )}
        </div>
      )}

      {/* Lock dialog */}
      {LockDialog}

      {/* ── Main Channel Grid ── */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, marginTop: isMobile ? 16 : 0 }}>

        {/* Desktop search */}
        {!isMobile && (
          <div style={{ position: "relative", marginBottom: 16 }}>
            <Search style={{ position: "absolute", left: 16, top: "50%", transform: "translateY(-50%)", width: 20, height: 20, color: "hsl(var(--muted-foreground))" }} />
            <Input
              placeholder="Search channels..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-card border-border/50 text-lg rounded-xl focus-visible:ring-primary shadow-sm"
              style={{ width: "100%", height: 56, paddingLeft: 48 }}
            />
          </div>
        )}

        {/* ── Recently Watched Section ── */}
        {showRecentSection && (
          <div style={{ marginBottom: 24 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <Clock style={{ width: 16, height: 16, color: "hsl(var(--muted-foreground))" }} />
              <span style={{ fontSize: 13, fontWeight: 600, color: "hsl(var(--muted-foreground))", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Recently Watched
              </span>
            </div>
            <div
              style={{
                display: "flex",
                gap: 10,
                overflowX: "auto",
                paddingBottom: 8,
                scrollbarWidth: "none",
                msOverflowStyle: "none",
              }}
            >
              {recentChannels.map((entry) => (
                <div
                  key={entry.id}
                  onClick={() => openRecentChannel(entry)}
                  style={{
                    flexShrink: 0,
                    width: 80,
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <div
                    style={{
                      width: 72,
                      height: 72,
                      borderRadius: 12,
                      background: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border) / 0.5)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                      padding: 6,
                      transition: "border-color 0.2s, box-shadow 0.2s",
                    }}
                    className="hover:border-primary/50 hover:shadow-[0_0_12px_rgba(225,29,72,0.25)]"
                  >
                    {entry.logoUrl ? (
                      <img
                        src={entry.logoUrl}
                        alt={entry.name}
                        style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                        loading="lazy"
                      />
                    ) : (
                      <Tv style={{ width: 28, height: 28, color: "hsl(var(--muted-foreground) / 0.4)" }} />
                    )}
                  </div>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 500,
                      color: "hsl(var(--foreground))",
                      textAlign: "center",
                      width: "100%",
                      overflow: "hidden",
                      whiteSpace: "nowrap",
                      textOverflow: "ellipsis",
                      lineHeight: 1.3,
                    }}
                  >
                    {entry.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Count bar */}
        {!isLoading && totalCount > 0 && (
          <div style={{ marginBottom: 12, fontSize: 13, color: "hsl(var(--muted-foreground))", display: "flex", alignItems: "center", gap: 6 }}>
            <span>
              Showing <strong style={{ color: "hsl(var(--foreground))" }}>{displayedChannels.length.toLocaleString()}</strong>
              {" "}of{" "}
              <strong style={{ color: "hsl(var(--foreground))" }}>{totalCount.toLocaleString()}</strong>
              {" "}channels
            </span>
            {hasNextPage && (
              <span style={{ fontSize: 11, background: "hsl(var(--primary) / 0.15)", color: "hsl(var(--primary))", borderRadius: 999, padding: "2px 8px", fontWeight: 500 }}>
                scroll for more
              </span>
            )}
          </div>
        )}

        {/* Favorites badge (mobile) */}
        {isMobile && showFavoritesOnly && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <span className="text-xs text-muted-foreground">Showing:</span>
            <span className="inline-flex items-center gap-1 text-xs bg-primary/10 text-primary border border-primary/20 rounded-full px-2.5 py-1 font-medium">
              <Heart style={{ width: 12, height: 12, fill: "currentColor" }} /> Favorites
            </span>
          </div>
        )}

        <div style={{ flex: 1, overflowY: "auto" }}>
          {isLoading ? (
            <div style={skeletonStyle}>
              {[...Array(isMobile && mobileView === "grid" ? 12 : 8)].map((_, i) =>
                isMobile && mobileView === "grid" ? (
                  <div key={i} style={{ ...mobileColStyle, borderRadius: 12, overflow: "hidden", background: "hsl(var(--card))", border: "1px solid hsl(var(--border) / 0.5)", animation: "pulse 2s infinite" }}>
                    <div style={{ paddingBottom: "100%", position: "relative", background: "hsl(var(--secondary))" }} />
                    <div style={{ padding: "6px 6px", borderTop: "1px solid hsl(var(--border) / 0.3)" }}>
                      <div style={{ height: 10, background: "hsl(var(--secondary))", borderRadius: 4, width: "75%", margin: "0 auto" }} />
                    </div>
                  </div>
                ) : (
                  <div key={i} style={{ height: 96, borderRadius: 12, background: "hsl(var(--card))", border: "1px solid hsl(var(--border) / 0.5)", padding: 16, display: "flex", alignItems: "center", gap: 16, animation: "pulse 2s infinite" }}>
                    <div style={{ width: 64, height: 64, background: "hsl(var(--secondary))", borderRadius: 8, flexShrink: 0 }} />
                    <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ height: 16, background: "hsl(var(--secondary))", borderRadius: 4, width: "75%" }} />
                      <div style={{ height: 12, background: "hsl(var(--secondary))", borderRadius: 4, width: "50%" }} />
                    </div>
                  </div>
                )
              )}
            </div>
          ) : !displayedChannels.length ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "50vh", textAlign: "center" }}>
              {showFavoritesOnly ? (
                <>
                  <Heart style={{ width: 64, height: 64, color: "hsl(var(--muted-foreground) / 0.3)", marginBottom: 16 }} />
                  <h3 className="text-2xl font-bold mb-2">No favorites yet</h3>
                  <p className="text-muted-foreground">Tap the heart on any channel to add it here.</p>
                </>
              ) : (
                <>
                  <Tv style={{ width: 64, height: 64, color: "hsl(var(--muted-foreground) / 0.3)", marginBottom: 16 }} />
                  <h3 className="text-2xl font-bold mb-2">No channels found</h3>
                  <p className="text-muted-foreground">Try adjusting your search or category filter.</p>
                </>
              )}
            </div>
          ) : (
            <>
              <div style={gridStyle}>
                {displayedChannels.map(channel => {
                  // ── Mobile grid card (compact 3-col) ──
                  if (isMobile && mobileView === "grid") {
                    return (
                      <div key={channel.id} onClick={() => openChannel(channel.id)} style={{ ...mobileColStyle, display: "block", textDecoration: "none", cursor: "pointer" }}>
                        <div style={{ position: "relative", background: "hsl(var(--card))", border: "1px solid hsl(var(--border) / 0.5)", borderRadius: 12, overflow: "hidden", cursor: "pointer", width: "100%" }}>
                          <div style={{ position: "relative", width: "100%", paddingBottom: "100%", background: "hsl(var(--background) / 0.6)", overflow: "hidden" }}>
                            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", padding: 8 }}>
                              {channel.logoUrl ? (
                                <img src={channel.logoUrl} alt={channel.name} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} loading="lazy" />
                              ) : (
                                <Tv style={{ width: 28, height: 28, color: "hsl(var(--muted-foreground) / 0.4)" }} />
                              )}
                            </div>
                            <button
                              onClick={(e) => toggleFavorite(e, channel)}
                              style={{
                                position: "absolute", top: 4, right: 4, width: 22, height: 22, borderRadius: "50%",
                                background: channel.isFavorite ? "hsl(var(--primary))" : "hsl(var(--background) / 0.75)",
                                border: channel.isFavorite ? "none" : "1px solid hsl(var(--border) / 0.6)",
                                display: "flex", alignItems: "center", justifyContent: "center",
                                boxShadow: channel.isFavorite ? "0 0 6px rgba(225,29,72,0.6)" : "none",
                                cursor: "pointer", zIndex: 2, padding: 0, backdropFilter: "blur(4px)",
                              }}
                              title={channel.isFavorite ? "Remove from favorites" : "Add to favorites"}
                            >
                              <Heart style={{ width: 11, height: 11, color: channel.isFavorite ? "white" : "hsl(var(--muted-foreground))", fill: channel.isFavorite ? "currentColor" : "none" }} />
                            </button>
                          </div>
                          <div style={{ padding: "4px 6px 5px", borderTop: "1px solid hsl(var(--border) / 0.3)" }}>
                            <p style={{ fontSize: 10, fontWeight: 500, color: "hsl(var(--foreground))", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", textAlign: "center", lineHeight: 1.3 }}>
                              {channel.name}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  // ── Mobile list card + Desktop card ──
                  return (
                    <div key={channel.id} onClick={() => openChannel(channel.id)} style={{ cursor: "pointer" }}>
                      <div className="group relative bg-card border border-border/50 hover:border-primary/50 hover:bg-secondary/30 rounded-xl p-4 transition-all duration-300 cursor-pointer flex items-center gap-4">
                        <div className="w-16 h-16 rounded-lg bg-background flex items-center justify-center shrink-0 overflow-hidden relative">
                          {channel.logoUrl ? (
                            <img src={channel.logoUrl} alt={channel.name} className="w-full h-full object-contain p-2" loading="lazy" />
                          ) : (
                            <Tv className="w-6 h-6 text-muted-foreground/50" />
                          )}
                          <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <Play className="w-6 h-6 text-white fill-current ml-1" />
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="font-semibold text-foreground group-hover:text-primary transition-colors truncate pr-8">{channel.name}</h4>
                          {channel.groupTitle && <p className="text-xs text-muted-foreground truncate">{channel.groupTitle}</p>}
                          {/* EPG: desktop always, mobile only in list view */}
                          {(!isMobile || mobileView === "list") && (
                            <div className="mt-2 flex flex-col gap-1">
                              <div className="flex items-center gap-2 text-xs">
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold text-red-500 bg-red-500/10 tracking-widest shrink-0">
                                  <Radio className="w-3 h-3 animate-pulse" /> LIVE
                                </span>
                                <span className="font-medium text-foreground truncate">{getEpgProgram(channel.name, 0)}</span>
                                <span className="text-muted-foreground shrink-0 text-[10px]">{getTimeSlot(0)}</span>
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                                <span className="shrink-0 font-medium opacity-75">Next:</span>
                                <span className="truncate">{getEpgProgram(channel.name, 1)}</span>
                                <span className="shrink-0 text-[10px]">{getTimeSlot(1)}</span>
                              </div>
                            </div>
                          )}
                        </div>
                        <button
                          onClick={(e) => { e.stopPropagation(); toggleFavorite(e, channel); }}
                          className={`absolute top-4 right-4 p-2 rounded-full transition-all duration-300 ${
                            channel.isFavorite
                              ? "opacity-100 text-primary hover:bg-primary/10"
                              : "opacity-0 group-hover:opacity-100 text-muted-foreground hover:bg-secondary hover:text-white"
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${channel.isFavorite ? "fill-current drop-shadow-[0_0_8px_rgba(225,29,72,0.8)]" : ""}`} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Sentinel element — Intersection Observer watches this */}
              <div ref={sentinelRef} style={{ height: 1 }} />

              {/* Loading more indicator */}
              {isFetchingNextPage && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, padding: "24px 0", color: "hsl(var(--muted-foreground))" }}>
                  <Loader2 style={{ width: 20, height: 20, animation: "spin 1s linear infinite" }} />
                  <span style={{ fontSize: 14 }}>Loading more channels…</span>
                </div>
              )}

              {/* End of list */}
              {!hasNextPage && displayedChannels.length > 0 && totalCount > PAGE_SIZE && (
                <div style={{ textAlign: "center", padding: "20px 0 32px", fontSize: 13, color: "hsl(var(--muted-foreground) / 0.6)" }}>
                  All {totalCount.toLocaleString()} channels loaded
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
