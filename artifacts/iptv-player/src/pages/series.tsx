import { useState, useMemo, useEffect, useCallback } from "react";
import { Link, useLocation } from "wouter";
import { 
  useListSeries, 
  useListSeriesCategories,
  useGetSeriesById,
  useListSeasons,
  useListEpisodes,
  useAddFavorite, 
  useRemoveFavorite,
  getListSeriesQueryKey,
  getGetSeriesByIdQueryKey,
  getListSeasonsQueryKey,
  getListEpisodesQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Search, Clapperboard, Heart, Play, ChevronDown, X, LayoutGrid, List, Layers, Clock, CheckCircle2, RotateCcw, Youtube, Plus } from "lucide-react";
import { detectUrlType, urlTypeLabel, urlTypeBadgeClass } from "@/lib/url-type";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useListAccounts } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLockGate } from "@/hooks/use-lock-gate";

export default function SeriesPage() {
  const [, navigate] = useLocation();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>(undefined);
  const [selectedSeriesId, setSelectedSeriesId] = useState<number | null>(null);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileView, setMobileView] = useState<"grid" | "list">("grid");
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);

  // ── Add Series dialog state ─────────────────────────────────────────────
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState("");
  const [addUrl, setAddUrl] = useState("");
  const [addCategory, setAddCategory] = useState("");
  const [addPoster, setAddPoster] = useState("");
  const [addSubmitting, setAddSubmitting] = useState(false);
  const addUrlType = detectUrlType(addUrl);

  // JS-based breakpoint — reliable unlike Tailwind v4 md: classes
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 500);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: categoriesData } = useListSeriesCategories();

  const queryParams = useMemo(() => ({
    search: debouncedSearch || undefined,
    category: selectedCategory,
    limit: 50,
  }), [debouncedSearch, selectedCategory]);

  const { data: seriesData, isLoading } = useListSeries(queryParams);

  // Client-side favorites filter (same pattern as /live)
  const displayedSeries = useMemo(() => {
    if (!seriesData?.items) return [];
    if (showFavoritesOnly) return seriesData.items.filter(s => s.isFavorite);
    return seriesData.items;
  }, [seriesData?.items, showFavoritesOnly]);

  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: accountsData } = useListAccounts();

  // ── Add Series submit ────────────────────────────────────────────────────
  const handleAddSeries = async () => {
    if (!addName.trim()) return;
    setAddSubmitting(true);
    try {
      const accountId = accountsData?.[0]?.id ?? 1;
      const res = await fetch("/api/series", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId,
          name: addName.trim(),
          streamUrl: addUrl.trim() || null,
          category: addCategory.trim() || null,
          posterUrl: addPoster.trim() || null,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      queryClient.invalidateQueries({ queryKey: getListSeriesQueryKey() });
      toast({ title: "Series added" });
      setAddOpen(false);
      setAddName(""); setAddUrl(""); setAddCategory(""); setAddPoster("");
    } catch {
      toast({ title: "Failed to add series", variant: "destructive" });
    } finally {
      setAddSubmitting(false);
    }
  };

  const addFavorite = useAddFavorite({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListSeriesQueryKey() });
        if (selectedSeriesId) {
          queryClient.invalidateQueries({ queryKey: getGetSeriesByIdQueryKey(selectedSeriesId) });
        }
        toast({ title: "Added to favorites" });
      }
    }
  });

  const removeFavorite = useRemoveFavorite({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListSeriesQueryKey() });
        if (selectedSeriesId) {
          queryClient.invalidateQueries({ queryKey: getGetSeriesByIdQueryKey(selectedSeriesId) });
        }
        toast({ title: "Removed from favorites" });
      }
    }
  });

  const toggleFavorite = (e: React.MouseEvent, series: any) => {
    e.stopPropagation();
    if (series.isFavorite) {
      removeFavorite.mutate({ id: series.favoriteId! } as any);
    } else {
      addFavorite.mutate({ data: { itemType: "series", itemId: series.id } });
    }
  };

  const toggleMobileSearch = () => {
    if (mobileSearchOpen) setSearch("");
    setMobileSearchOpen(prev => !prev);
  };

  // ── Inline style helpers (same as /live) ──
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

  // 3-col poster grid on mobile
  const mobileColStyle: React.CSSProperties = {
    width: "calc(33.333% - 6px)",
    flexShrink: 0,
    flexGrow: 0,
    minWidth: 0,
    boxSizing: "border-box",
  };

  return (
    <div className="animate-in fade-in duration-500">

      {/* ── Desktop: Header + Search ── */}
      {!isMobile && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">TV Series</h1>
            <p className="text-muted-foreground mt-1">Binge your favorite shows</p>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" className="h-10 px-4 gap-2 border-border/50" onClick={() => setAddOpen(true)}>
              <Plus className="w-4 h-4" />
              Add Series
            </Button>
            <div className="relative w-full md:w-96 shrink-0">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <Input
                placeholder="Search series..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-12 pl-12 bg-card border-border/50 rounded-xl focus-visible:ring-primary shadow-sm"
              />
            </div>
          </div>
        </div>
      )}

      {/* ── Mobile: Sticky control bar ── */}
      {isMobile && (
        <div
          style={{
            position: "sticky",
            top: 64,
            zIndex: 40,
            background: "hsl(var(--background) / 0.95)",
            backdropFilter: "blur(8px)",
            borderBottom: "1px solid hsl(var(--border) / 0.3)",
            paddingTop: 12,
            paddingBottom: 12,
            marginLeft: -16,
            marginRight: -16,
            paddingLeft: 16,
            paddingRight: 16,
            marginBottom: 16,
          }}
        >
          {/* Row: [Dropdown] [♥] [🔍] [⊞/≡] */}
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {/* Category dropdown */}
            <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
              <select
                value={selectedCategory ?? ""}
                onChange={(e) => {
                  setSelectedCategory(e.target.value || undefined);
                  setShowFavoritesOnly(false);
                }}
                style={{
                  width: "100%",
                  height: 40,
                  borderRadius: 12,
                  border: "1px solid hsl(var(--border) / 0.5)",
                  background: "hsl(var(--card))",
                  color: "hsl(var(--foreground))",
                  fontSize: 14,
                  paddingLeft: 12,
                  paddingRight: 32,
                  appearance: "none",
                  cursor: "pointer",
                  outline: "none",
                }}
              >
                <option value="">All Series</option>
                {categoriesData?.map(cat => (
                  <option key={cat.name} value={cat.name}>{cat.name || "Other"}</option>
                ))}
              </select>
              <ChevronDown
                style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", width: 16, height: 16, pointerEvents: "none", color: "hsl(var(--muted-foreground))" }}
              />
            </div>

            {/* Favorites toggle */}
            <button
              onClick={() => { setShowFavoritesOnly(prev => !prev); setSelectedCategory(undefined); }}
              style={iconBtnStyle(showFavoritesOnly)}
              title="Favorites"
            >
              <Heart style={{ width: 16, height: 16, fill: showFavoritesOnly ? "currentColor" : "none" }} />
            </button>

            {/* Search toggle */}
            <button onClick={toggleMobileSearch} style={iconBtnStyle(mobileSearchOpen)} title="Search">
              {mobileSearchOpen
                ? <X style={{ width: 16, height: 16 }} />
                : <Search style={{ width: 16, height: 16 }} />
              }
            </button>

            {/* Grid / List toggle */}
            <button
              onClick={() => setMobileView(v => v === "grid" ? "list" : "grid")}
              style={iconBtnStyle(false)}
              title={mobileView === "grid" ? "Switch to list" : "Switch to grid"}
            >
              {mobileView === "grid"
                ? <List style={{ width: 16, height: 16, color: "hsl(var(--foreground))" }} />
                : <LayoutGrid style={{ width: 16, height: 16, color: "hsl(var(--foreground))" }} />
              }
            </button>

            {/* Add Series */}
            <button onClick={() => setAddOpen(true)} style={iconBtnStyle(false)} title="Add Series">
              <Plus style={{ width: 16, height: 16, color: "hsl(var(--foreground))" }} />
            </button>
          </div>

          {/* Expandable search input */}
          {mobileSearchOpen && (
            <div style={{ position: "relative", marginTop: 8 }}>
              <Search style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", width: 16, height: 16, color: "hsl(var(--muted-foreground))", pointerEvents: "none" }} />
              <Input
                placeholder="Search series..."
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

      {/* ── Desktop: Category pills ── */}
      {!isMobile && (
        <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none border-b border-border/50 mb-6">
          <button
            onClick={() => setSelectedCategory(undefined)}
            className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium transition-all whitespace-nowrap ${
              !selectedCategory
                ? "bg-primary text-primary-foreground shadow-[0_0_12px_rgba(225,29,72,0.4)]"
                : "bg-secondary/60 text-muted-foreground hover:text-foreground"
            }`}
          >
            All Series
          </button>
          {categoriesData?.map(cat => (
            <button
              key={cat.name}
              onClick={() => setSelectedCategory(cat.name)}
              className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium transition-all whitespace-nowrap ${
                selectedCategory === cat.name
                  ? "bg-primary text-primary-foreground shadow-[0_0_12px_rgba(225,29,72,0.4)]"
                  : "bg-secondary/60 text-muted-foreground hover:text-foreground"
              }`}
            >
              {cat.name || "Other"}
              <span className="ml-1.5 text-[10px] opacity-60">({cat.count})</span>
            </button>
          ))}
        </div>
      )}

      {/* ── Favorites badge (mobile) ── */}
      {isMobile && showFavoritesOnly && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <span className="text-xs text-muted-foreground">Showing:</span>
          <span className="inline-flex items-center gap-1 text-xs bg-primary/10 text-primary border border-primary/20 rounded-full px-2.5 py-1 font-medium">
            <Heart style={{ width: 12, height: 12, fill: "currentColor" }} /> Favorites
          </span>
        </div>
      )}

      {/* ── Content ── */}
      {isLoading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: "12px" }}>
          {[...Array(18)].map((_, i) => (
            <div key={i} className="space-y-3">
              <div className="aspect-[2/3] rounded-xl bg-card border border-border/50 animate-pulse" />
              <div className="h-4 bg-secondary rounded w-3/4 animate-pulse" />
              <div className="h-3 bg-secondary rounded w-1/2 animate-pulse" />
            </div>
          ))}
        </div>
      ) : !displayedSeries.length ? (
        <div className="flex flex-col items-center justify-center h-[40vh] text-center">
          {showFavoritesOnly ? (
            <>
              <Heart style={{ width: 64, height: 64, color: "hsl(var(--muted-foreground) / 0.3)", marginBottom: 16 }} />
              <h3 className="text-2xl font-bold mb-2">No favorites yet</h3>
              <p className="text-muted-foreground">Tap the heart on any series to add it here.</p>
            </>
          ) : (
            <>
              <Clapperboard className="w-16 h-16 text-muted-foreground/30 mb-4" />
              <h3 className="text-2xl font-bold text-foreground mb-2">No series found</h3>
              <p className="text-muted-foreground">Try adjusting your search or category filter.</p>
            </>
          )}
        </div>

      ) : isMobile && mobileView === "grid" ? (
        // ── Mobile 3-col poster grid ──
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, paddingBottom: 96 }}>
          {displayedSeries.map(series => (
            <div
              key={series.id}
              style={{ ...mobileColStyle, cursor: "pointer" }}
              onClick={() => setSelectedSeriesId(series.id)}
            >
              {/* Poster — aspect-[2/3] via padding-bottom trick */}
              <div style={{ position: "relative", width: "100%", paddingBottom: "150%", background: "hsl(var(--secondary))", borderRadius: 12, overflow: "hidden", border: "1px solid hsl(var(--border) / 0.5)" }}>
                <div style={{ position: "absolute", inset: 0 }}>
                  {series.posterUrl ? (
                    <img src={series.posterUrl} alt={series.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />
                  ) : (
                    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Clapperboard style={{ width: 28, height: 28, color: "hsl(var(--muted-foreground) / 0.4)" }} />
                    </div>
                  )}
                  {/* Season count badge */}
                  {series.seasonCount ? (
                    <div style={{ position: "absolute", bottom: 4, left: 4, padding: "2px 5px", borderRadius: 4, background: "rgba(0,0,0,0.65)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", gap: 3, border: "1px solid rgba(255,255,255,0.1)" }}>
                      <Layers style={{ width: 9, height: 9, color: "white" }} />
                      <span style={{ fontSize: 9, fontWeight: 700, color: "white", textTransform: "uppercase", letterSpacing: 0.5 }}>{series.seasonCount}S</span>
                    </div>
                  ) : null}
                  {/* Favorite button */}
                  <button
                    onClick={(e) => { e.stopPropagation(); toggleFavorite(e, series); }}
                    style={{
                      position: "absolute", top: 4, right: 4,
                      width: 22, height: 22, borderRadius: "50%",
                      background: series.isFavorite ? "hsl(var(--primary))" : "hsl(var(--background) / 0.75)",
                      border: series.isFavorite ? "none" : "1px solid hsl(var(--border) / 0.6)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      boxShadow: series.isFavorite ? "0 0 6px rgba(225,29,72,0.6)" : "none",
                      cursor: "pointer", zIndex: 2, padding: 0, backdropFilter: "blur(4px)",
                    }}
                    title={series.isFavorite ? "Remove from favorites" : "Add to favorites"}
                  >
                    <Heart style={{ width: 11, height: 11, color: series.isFavorite ? "white" : "hsl(var(--muted-foreground))", fill: series.isFavorite ? "currentColor" : "none" }} />
                  </button>
                </div>
              </div>
              <p style={{ fontSize: 10, fontWeight: 500, color: "hsl(var(--foreground))", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", marginTop: 4, lineHeight: 1.3 }}>
                {series.name}
              </p>
            </div>
          ))}
        </div>

      ) : isMobile && mobileView === "list" ? (
        // ── Mobile list view ──
        <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingBottom: 96 }}>
          {displayedSeries.map(series => (
            <div
              key={series.id}
              onClick={() => setSelectedSeriesId(series.id)}
              style={{ display: "flex", alignItems: "center", gap: 12, padding: 12, background: "hsl(var(--card))", border: "1px solid hsl(var(--border) / 0.5)", borderRadius: 12, cursor: "pointer" }}
            >
              {/* Thumbnail */}
              <div style={{ width: 52, height: 76, borderRadius: 8, overflow: "hidden", background: "hsl(var(--secondary))", flexShrink: 0 }}>
                {series.posterUrl ? (
                  <img src={series.posterUrl} alt={series.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />
                ) : (
                  <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <Clapperboard style={{ width: 20, height: 20, color: "hsl(var(--muted-foreground) / 0.4)" }} />
                  </div>
                )}
              </div>
              {/* Info */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <h4 style={{ fontWeight: 600, fontSize: 14, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", color: "hsl(var(--foreground))", marginBottom: 4 }}>{series.name}</h4>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  {series.releaseDate && <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>{new Date(series.releaseDate).getFullYear()}</span>}
                  {series.seasonCount ? (
                    <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))", display: "flex", alignItems: "center", gap: 3 }}>
                      <Layers style={{ width: 11, height: 11 }} />{series.seasonCount} {series.seasonCount === 1 ? "Season" : "Seasons"}
                    </span>
                  ) : null}
                  {series.category && <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{series.category}</span>}
                </div>
              </div>
              {/* Favorite */}
              <button
                onClick={(e) => { e.stopPropagation(); toggleFavorite(e, series); }}
                style={{ flexShrink: 0, width: 32, height: 32, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", border: "none", cursor: "pointer" }}
              >
                <Heart style={{ width: 16, height: 16, color: series.isFavorite ? "hsl(var(--primary))" : "hsl(var(--muted-foreground))", fill: series.isFavorite ? "currentColor" : "none" }} />
              </button>
            </div>
          ))}
        </div>

      ) : (
        // ── Desktop poster grid ──
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: "12px", paddingBottom: "16px" }}>
          {displayedSeries.map((series, idx) => (
            <div
              key={series.id}
              className="group cursor-pointer"
              onClick={() => setSelectedSeriesId(series.id)}
              style={{ animationDelay: `${idx * 30}ms` }}
            >
              <div className="relative aspect-[2/3] rounded-xl overflow-hidden mb-3 bg-secondary border border-transparent group-hover:border-primary/50 transition-all duration-300 shadow-md group-hover:shadow-[0_8px_30px_rgba(0,0,0,0.5)]">
                {series.posterUrl ? (
                  <img src={series.posterUrl} alt={series.name} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" loading="lazy" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-card">
                    <Clapperboard className="w-12 h-12 text-muted-foreground/30" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                  {(series as any).streamUrl && (
                    <button
                      onClick={(e) => { e.stopPropagation(); navigate(`/player?url=${encodeURIComponent((series as any).streamUrl)}&title=${encodeURIComponent(series.name)}&type=movie&id=${series.id}&from=/series`); }}
                      className="py-1.5 px-3 rounded-full bg-primary/90 text-white font-medium text-xs shadow-[0_0_16px_rgba(225,29,72,0.6)] transform translate-y-2 group-hover:translate-y-0 transition-transform duration-300 backdrop-blur-sm flex items-center gap-1.5"
                    >
                      <Play className="w-3 h-3 fill-current" /> Watch
                    </button>
                  )}
                  <div className="py-2 px-4 rounded-full bg-black/60 text-white font-medium text-xs shadow-md transform translate-y-4 group-hover:translate-y-0 transition-transform duration-300 backdrop-blur-sm">
                    Episodes
                  </div>
                </div>
                <button
                  onClick={(e) => toggleFavorite(e, series)}
                  className={`absolute top-3 right-3 p-2 rounded-full backdrop-blur-md transition-all duration-300 z-10 ${
                    series.isFavorite
                      ? "bg-black/40 text-primary opacity-100"
                      : "bg-black/20 text-white/70 opacity-0 group-hover:opacity-100 hover:bg-black/50 hover:text-white"
                  }`}
                >
                  <Heart className={`w-4 h-4 ${series.isFavorite ? "fill-current drop-shadow-[0_0_8px_rgba(225,29,72,0.8)]" : ""}`} />
                </button>
                {series.seasonCount ? (
                  <div className="absolute bottom-3 left-3 px-2 py-1 rounded bg-black/60 backdrop-blur-md text-[10px] font-bold text-white uppercase tracking-wider flex items-center gap-1 border border-white/10">
                    <Layers className="w-3 h-3" />
                    {series.seasonCount} {series.seasonCount === 1 ? "Season" : "Seasons"}
                  </div>
                ) : null}
              </div>
              <h3 className="font-semibold text-sm line-clamp-1 group-hover:text-primary transition-colors pr-2" title={series.name}>{series.name}</h3>
              <div className="flex items-center gap-2 mt-1">
                {series.releaseDate && <span className="text-xs text-muted-foreground">{new Date(series.releaseDate).getFullYear()}</span>}
                {series.releaseDate && series.category && <span className="text-[10px] text-muted-foreground/50">•</span>}
                {series.category && <span className="text-xs text-muted-foreground truncate">{series.category}</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Series Detail Sheet ── */}
      <SeriesDetailSheet
        id={selectedSeriesId}
        open={selectedSeriesId !== null}
        onOpenChange={(open: boolean) => !open && setSelectedSeriesId(null)}
        onToggleFavorite={toggleFavorite}
      />

      {/* ── Add Series Dialog ─────────────────────────────────────────────── */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md bg-background border-border/60">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Clapperboard className="w-5 h-5 text-primary" />
              Add Series
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Title <span className="text-primary">*</span></label>
              <Input
                placeholder="Series name"
                value={addName}
                onChange={e => setAddName(e.target.value)}
                className="bg-card border-border/50 focus-visible:ring-primary"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium flex items-center gap-2">
                <Youtube className="w-3.5 h-3.5" />
                Direct Stream URL
                {addUrlType !== "unknown" && addUrl.trim() && (
                  <span className={`text-xs px-2 py-0.5 rounded-full border font-semibold ${urlTypeBadgeClass(addUrlType)}`}>
                    {urlTypeLabel(addUrlType)}
                  </span>
                )}
              </label>
              <Input
                placeholder="YouTube, HLS, MP4, FTP..."
                value={addUrl}
                onChange={e => setAddUrl(e.target.value)}
                className="bg-card border-border/50 focus-visible:ring-primary font-mono text-sm"
              />
              <p className="text-xs text-muted-foreground">Optional — adds a direct watch button if provided</p>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Category</label>
              <Input
                placeholder="e.g. Drama, Anime..."
                value={addCategory}
                onChange={e => setAddCategory(e.target.value)}
                className="bg-card border-border/50 focus-visible:ring-primary"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Poster URL</label>
              <Input
                placeholder="https://...poster.jpg"
                value={addPoster}
                onChange={e => setAddPoster(e.target.value)}
                className="bg-card border-border/50 focus-visible:ring-primary font-mono text-sm"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setAddOpen(false)} className="border-border/50">Cancel</Button>
            <Button
              onClick={handleAddSeries}
              disabled={!addName.trim() || addSubmitting}
              className="bg-primary hover:bg-primary/90"
            >
              {addSubmitting ? "Adding..." : "Add Series"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SeriesDetailSheet({ id, open, onOpenChange, onToggleFavorite }: any) {
  const [, navigate] = useLocation();
  const { checkLock, LockDialog } = useLockGate();
  const { data: series, isLoading } = useGetSeriesById(id as number, {
    query: { enabled: id !== null, queryKey: getGetSeriesByIdQueryKey(id as number) }
  });

  const { data: seasons } = useListSeasons(id as number, {
    query: { enabled: id !== null, queryKey: getListSeasonsQueryKey(id as number) }
  });

  const [selectedSeasonNum, setSelectedSeasonNum] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (seasons && seasons.length > 0 && !selectedSeasonNum) {
      setSelectedSeasonNum(seasons[0].seasonNum);
    }
  }, [seasons]);

  useEffect(() => {
    if (!open) {
      setTimeout(() => setSelectedSeasonNum(undefined), 300);
    }
  }, [open]);

  const { data: episodes, isLoading: isLoadingEpisodes } = useListEpisodes(
    id as number,
    selectedSeasonNum as number,
    { query: { enabled: id !== null && selectedSeasonNum !== undefined, queryKey: getListEpisodesQueryKey(id as number, selectedSeasonNum as number) } }
  );

  return (
    <>
    {/* Lock dialog — must be rendered for PIN prompt to appear */}
    {LockDialog}
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-xl md:max-w-3xl bg-background/95 backdrop-blur-xl border-l-border/50 p-0 overflow-y-auto">
        {isLoading || !series ? (
          <div className="h-full flex items-center justify-center">
            <div className="w-12 h-12 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
          </div>
        ) : (
          <div className="relative min-h-full pb-20">
            <div className="h-72 md:h-96 relative shrink-0">
              {series.posterUrl ? (
                <>
                  <div className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-20 filter blur-sm" style={{ backgroundImage: `url(${series.posterUrl})` }} />
                  <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent" />
                </>
              ) : (
                <div className="absolute inset-0 bg-secondary" />
              )}
              <div className="absolute bottom-0 left-0 p-8 w-full flex items-end gap-6">
                <div className="w-32 md:w-44 aspect-[2/3] rounded-xl overflow-hidden shadow-2xl shrink-0 border border-border/50 hidden sm:block">
                  {series.posterUrl ? (
                    <img src={series.posterUrl} alt={series.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-card flex items-center justify-center">
                      <Clapperboard className="w-10 h-10 text-muted-foreground/30" />
                    </div>
                  )}
                </div>
                <div className="flex-1 pb-2">
                  <h2 className="text-3xl md:text-5xl font-bold mb-3 leading-tight drop-shadow-lg text-white">{series.name}</h2>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium text-gray-300 mb-4">
                    {series.releaseDate && <span>{new Date(series.releaseDate).getFullYear()}</span>}
                    {series.category && (
                      <span className="px-2.5 py-0.5 rounded bg-white/10 backdrop-blur-md">{series.category}</span>
                    )}
                    {seasons && seasons.length > 0 && (
                      <span className="flex items-center gap-1 text-primary">
                        <Layers className="w-4 h-4" /> {seasons.length} Seasons
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Direct Watch button — shown when series has a streamUrl */}
                    {(series as any).streamUrl && (() => {
                      const uType = detectUrlType((series as any).streamUrl);
                      const isYt = uType === "youtube";
                      return (
                        <Button
                          size="sm"
                          className="h-10 px-4 bg-primary hover:bg-primary/90 text-white shadow-[0_0_16px_rgba(225,29,72,0.5)]"
                          onClick={() => {
                            checkLock((series as any).accountId, () => {
                              navigate(`/player?url=${encodeURIComponent((series as any).streamUrl)}&title=${encodeURIComponent(series.name)}&type=movie&id=${series.id}&from=/series`);
                            });
                          }}
                        >
                          {isYt ? <Youtube className="w-4 h-4 mr-2" /> : <Play className="w-4 h-4 mr-2 fill-current" />}
                          {isYt ? "Watch on YouTube" : "Watch"}
                        </Button>
                      );
                    })()}
                    <Button
                      size="sm"
                      variant="outline"
                      className={`h-10 px-4 bg-secondary/50 border-border/50 backdrop-blur-md ${series.isFavorite ? "text-primary border-primary/50" : ""}`}
                      onClick={(e) => onToggleFavorite(e, series)}
                    >
                      <Heart className={`w-4 h-4 mr-2 ${series.isFavorite ? "fill-current" : ""}`} />
                      {series.isFavorite ? "In Favorites" : "Add to Favorites"}
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-8 mt-6">
              {series.description && (
                <div className="mb-8 bg-secondary/20 p-5 rounded-xl border border-border/30 text-sm md:text-base leading-relaxed text-muted-foreground">
                  {series.description}
                </div>
              )}

              {seasons && seasons.length > 0 && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between border-b border-border/50 pb-4">
                    <h3 className="text-xl font-bold">Episodes</h3>
                    <Select
                      value={selectedSeasonNum?.toString()}
                      onValueChange={(v) => setSelectedSeasonNum(parseInt(v))}
                    >
                      <SelectTrigger className="w-[180px] bg-secondary/50 border-border/50 font-medium">
                        <SelectValue placeholder="Select season" />
                      </SelectTrigger>
                      <SelectContent>
                        {seasons.map(season => (
                          <SelectItem key={season.id} value={season.seasonNum.toString()}>
                            {season.name || `Season ${season.seasonNum}`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-3">
                    {isLoadingEpisodes ? (
                      [...Array(5)].map((_, i) => (
                        <div key={i} className="h-20 bg-secondary/30 rounded-xl animate-pulse" />
                      ))
                    ) : episodes && episodes.length > 0 ? (
                      episodes.map((episode, epIdx) => (
                        <div
                          key={episode.id}
                          className="group flex items-center gap-4 p-4 rounded-xl bg-card border border-border/30 hover:border-primary/50 hover:bg-secondary/30 transition-all cursor-pointer"
                          onClick={() => {
                            checkLock((series as any).accountId, () => {
                              const playlist = {
                                items: episodes.map((ep: any) => ({
                                  id: ep.id,
                                  name: `${series.name} - ${ep.name || `Episode ${ep.episodeNum}`}`,
                                  streamUrl: ep.streamUrl,
                                  type: "episode",
                                  accountId: (series as any).accountId,
                                })),
                                currentIndex: epIdx,
                              };
                              sessionStorage.setItem("vodPlaylist", JSON.stringify(playlist));
                              const title = `${series.name} - ${episode.name || `Episode ${episode.episodeNum}`}`;
                              // Resume at saved position (or 0 for fresh play)
                              navigate(`/player?url=${encodeURIComponent(episode.streamUrl)}&title=${encodeURIComponent(title)}&type=episode&id=${episode.id}&resume=${episode.progressSeconds ?? 0}&dur=${episode.durationSeconds ?? 0}&from=/series`);
                            });
                          }}
                        >
                          {/* Episode number badge — checkmark overlay if nearly finished */}
                          <div className="w-12 h-12 rounded-lg bg-secondary/80 flex flex-col items-center justify-center shrink-0 group-hover:bg-primary/20 transition-colors relative">
                            <span className="text-[10px] font-bold text-muted-foreground uppercase leading-none mb-1 group-hover:text-primary/70">Ep</span>
                            <span className="text-lg font-bold leading-none group-hover:text-primary">{episode.episodeNum}</span>
                            {episode.progressSeconds && episode.durationSeconds && (episode.progressSeconds / episode.durationSeconds) > 0.9 ? (
                              <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-primary flex items-center justify-center">
                                <CheckCircle2 className="w-3 h-3 text-white" />
                              </div>
                            ) : null}
                          </div>

                          {/* Info + progress bar */}
                          <div className="flex-1 min-w-0">
                            <h4 className="font-semibold truncate group-hover:text-primary transition-colors">
                              {episode.name || `Episode ${episode.episodeNum}`}
                            </h4>
                            <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                              {episode.durationSeconds && (
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3 h-3" /> {Math.floor(episode.durationSeconds / 60)}m
                                </span>
                              )}
                              {episode.progressSeconds && episode.durationSeconds ? (
                                <span className="flex items-center gap-1 text-primary font-medium">
                                  <Play className="w-3 h-3 fill-current" />
                                  {Math.floor((episode.progressSeconds / episode.durationSeconds) * 100)}% watched
                                </span>
                              ) : null}
                            </div>
                            {/* Visual progress bar — same style as movies */}
                            {episode.progressSeconds && episode.durationSeconds ? (
                              <div className="mt-2 h-1 rounded-full bg-secondary overflow-hidden">
                                <div
                                  className="h-full bg-primary rounded-full shadow-[0_0_6px_rgba(225,29,72,0.5)]"
                                  style={{ width: `${Math.min((episode.progressSeconds / episode.durationSeconds) * 100, 100)}%` }}
                                />
                              </div>
                            ) : null}
                          </div>

                          {/* Action buttons */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            {/* "From Start" button — only shown on hover when episode has progress */}
                            {episode.progressSeconds ? (
                              <button
                                title="Play from start"
                                className="w-8 h-8 rounded-full bg-secondary/80 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all hover:bg-secondary"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  checkLock((series as any).accountId, () => {
                                    const playlist = {
                                      items: episodes.map((ep: any) => ({
                                        id: ep.id,
                                        name: `${series.name} - ${ep.name || `Episode ${ep.episodeNum}`}`,
                                        streamUrl: ep.streamUrl,
                                        type: "episode",
                                        accountId: (series as any).accountId,
                                      })),
                                      currentIndex: epIdx,
                                    };
                                    sessionStorage.setItem("vodPlaylist", JSON.stringify(playlist));
                                    const title = `${series.name} - ${episode.name || `Episode ${episode.episodeNum}`}`;
                                    // Force resume=0 to restart from beginning
                                    navigate(`/player?url=${encodeURIComponent(episode.streamUrl)}&title=${encodeURIComponent(title)}&type=episode&id=${episode.id}&resume=0&dur=${episode.durationSeconds ?? 0}&from=/series`);
                                  });
                                }}
                              >
                                <RotateCcw className="w-3.5 h-3.5 text-muted-foreground" />
                              </button>
                            ) : null}
                            {/* Play / Resume indicator — primary tint when resuming */}
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all scale-75 group-hover:scale-100 ${episode.progressSeconds ? "bg-primary/20 border border-primary/40" : "bg-secondary"}`}>
                              <Play className={`w-4 h-4 ml-0.5 ${episode.progressSeconds ? "text-primary fill-primary/40" : "text-foreground"}`} />
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-10 text-muted-foreground">
                        No episodes found for this season.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
    </>
  );
}
