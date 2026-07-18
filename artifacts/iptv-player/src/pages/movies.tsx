import { useState, useMemo, useEffect, useCallback } from "react";
import { Link, useLocation } from "wouter";
import { 
  useListMovies, 
  useListMovieCategories, 
  useListAccounts,
  useAddFavorite, 
  useRemoveFavorite,
  getListMoviesQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Search, Film, Heart, Play, ChevronDown, X, LayoutGrid, List, Clock, Plus, Link2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useLockGate } from "@/hooks/use-lock-gate";
import { detectUrlType, urlTypeLabel, urlTypeBadgeClass } from "@/lib/url-type";

export default function MoviesPage() {
  const [, navigate] = useLocation();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>(undefined);
  const [selectedMovieId, setSelectedMovieId] = useState<number | null>(null);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileView, setMobileView] = useState<"grid" | "list">("grid");
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const { checkLock, LockDialog } = useLockGate();

  // ── Add Movie dialog state ──────────────────────────────────────────────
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

  const { data: categoriesData } = useListMovieCategories();
  const { data: accountsData } = useListAccounts();

  const queryParams = useMemo(() => ({
    search: debouncedSearch || undefined,
    category: selectedCategory,
    limit: 50,
  }), [debouncedSearch, selectedCategory]);

  const { data: moviesData, isLoading } = useListMovies(queryParams);

  // Client-side favorites filter (same pattern as /live)
  const displayedMovies = useMemo(() => {
    if (!moviesData?.items) return [];
    if (showFavoritesOnly) return moviesData.items.filter(m => m.isFavorite);
    return moviesData.items;
  }, [moviesData?.items, showFavoritesOnly]);

  const queryClient = useQueryClient();
  const { toast } = useToast();

  // ── Add Movie submit ────────────────────────────────────────────────────
  const handleAddMovie = async () => {
    if (!addName.trim()) return;
    setAddSubmitting(true);
    try {
      const accountId = accountsData?.[0]?.id ?? 1;
      const res = await fetch("/api/movies", {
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
      queryClient.invalidateQueries({ queryKey: getListMoviesQueryKey() });
      toast({ title: "Movie added" });
      setAddOpen(false);
      setAddName(""); setAddUrl(""); setAddCategory(""); setAddPoster("");
    } catch {
      toast({ title: "Failed to add movie", variant: "destructive" });
    } finally {
      setAddSubmitting(false);
    }
  };

  const addFavorite = useAddFavorite({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListMoviesQueryKey() });
        toast({ title: "Added to favorites" });
      }
    }
  });

  const removeFavorite = useRemoveFavorite({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListMoviesQueryKey() });
        toast({ title: "Removed from favorites" });
      }
    }
  });

  const toggleFavorite = (e: React.MouseEvent, movie: any) => {
    e.stopPropagation();
    if (movie.isFavorite) {
      removeFavorite.mutate({ id: movie.favoriteId! } as any);
    } else {
      addFavorite.mutate({ data: { itemType: "movie", itemId: movie.id } });
    }
  };

  const selectedMovie = useMemo(() =>
    moviesData?.items.find(m => m.id === selectedMovieId),
  [moviesData, selectedMovieId]);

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
            <h1 className="text-3xl font-bold tracking-tight">Movies</h1>
            <p className="text-muted-foreground mt-1">Explore your VOD library</p>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" className="h-10 px-4 gap-2 border-border/50" onClick={() => setAddOpen(true)}>
              <Plus className="w-4 h-4" />
              Add Movie
            </Button>
            <div className="relative w-full md:w-96 shrink-0">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <Input
                placeholder="Search movies..."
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
                <option value="">All Movies</option>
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

            {/* Add Movie */}
            <button onClick={() => setAddOpen(true)} style={iconBtnStyle(false)} title="Add Movie">
              <Plus style={{ width: 16, height: 16, color: "hsl(var(--foreground))" }} />
            </button>
          </div>

          {/* Expandable search input */}
          {mobileSearchOpen && (
            <div style={{ position: "relative", marginTop: 8 }}>
              <Search style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", width: 16, height: 16, color: "hsl(var(--muted-foreground))", pointerEvents: "none" }} />
              <Input
                placeholder="Search movies..."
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
            All Movies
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
      ) : !displayedMovies.length ? (
        <div className="flex flex-col items-center justify-center h-[40vh] text-center">
          {showFavoritesOnly ? (
            <>
              <Heart style={{ width: 64, height: 64, color: "hsl(var(--muted-foreground) / 0.3)", marginBottom: 16 }} />
              <h3 className="text-2xl font-bold mb-2">No favorites yet</h3>
              <p className="text-muted-foreground">Tap the heart on any movie to add it here.</p>
            </>
          ) : (
            <>
              <Film className="w-16 h-16 text-muted-foreground/30 mb-4" />
              <h3 className="text-2xl font-bold text-foreground mb-2">No movies found</h3>
              <p className="text-muted-foreground">Try adjusting your search or category filter.</p>
            </>
          )}
        </div>

      ) : isMobile && mobileView === "grid" ? (
        // ── Mobile 3-col poster grid ──
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, paddingBottom: 96 }}>
          {displayedMovies.map(movie => (
            <div
              key={movie.id}
              style={{ ...mobileColStyle, cursor: "pointer" }}
              onClick={() => setSelectedMovieId(movie.id)}
            >
              {/* Poster — aspect-[2/3] via padding-bottom trick */}
              <div style={{ position: "relative", width: "100%", paddingBottom: "150%", background: "hsl(var(--secondary))", borderRadius: 12, overflow: "hidden", border: "1px solid hsl(var(--border) / 0.5)" }}>
                <div style={{ position: "absolute", inset: 0 }}>
                  {movie.posterUrl ? (
                    <img src={movie.posterUrl} alt={movie.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />
                  ) : (
                    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Film style={{ width: 28, height: 28, color: "hsl(var(--muted-foreground) / 0.4)" }} />
                    </div>
                  )}
                  {/* Progress bar */}
                  {movie.progressSeconds && movie.durationSeconds ? (
                    <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 3, background: "rgba(0,0,0,0.5)" }}>
                      <div style={{ height: "100%", background: "hsl(var(--primary))", width: `${(movie.progressSeconds / movie.durationSeconds) * 100}%` }} />
                    </div>
                  ) : null}
                  {/* Favorite button */}
                  <button
                    onClick={(e) => { e.stopPropagation(); toggleFavorite(e, movie); }}
                    style={{
                      position: "absolute", top: 4, right: 4,
                      width: 22, height: 22, borderRadius: "50%",
                      background: movie.isFavorite ? "hsl(var(--primary))" : "hsl(var(--background) / 0.75)",
                      border: movie.isFavorite ? "none" : "1px solid hsl(var(--border) / 0.6)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      boxShadow: movie.isFavorite ? "0 0 6px rgba(225,29,72,0.6)" : "none",
                      cursor: "pointer", zIndex: 2, padding: 0, backdropFilter: "blur(4px)",
                    }}
                    title={movie.isFavorite ? "Remove from favorites" : "Add to favorites"}
                  >
                    <Heart style={{ width: 11, height: 11, color: movie.isFavorite ? "white" : "hsl(var(--muted-foreground))", fill: movie.isFavorite ? "currentColor" : "none" }} />
                  </button>
                </div>
              </div>
              <p style={{ fontSize: 10, fontWeight: 500, color: "hsl(var(--foreground))", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", marginTop: 4, lineHeight: 1.3 }}>
                {movie.name}
              </p>
            </div>
          ))}
        </div>

      ) : isMobile && mobileView === "list" ? (
        // ── Mobile list view ──
        <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingBottom: 96 }}>
          {displayedMovies.map(movie => (
            <div
              key={movie.id}
              onClick={() => setSelectedMovieId(movie.id)}
              style={{ display: "flex", alignItems: "center", gap: 12, padding: 12, background: "hsl(var(--card))", border: "1px solid hsl(var(--border) / 0.5)", borderRadius: 12, cursor: "pointer" }}
            >
              {/* Thumbnail */}
              <div style={{ width: 52, height: 76, borderRadius: 8, overflow: "hidden", background: "hsl(var(--secondary))", flexShrink: 0 }}>
                {movie.posterUrl ? (
                  <img src={movie.posterUrl} alt={movie.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />
                ) : (
                  <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <Film style={{ width: 20, height: 20, color: "hsl(var(--muted-foreground) / 0.4)" }} />
                  </div>
                )}
              </div>
              {/* Info */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <h4 style={{ fontWeight: 600, fontSize: 14, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", color: "hsl(var(--foreground))", marginBottom: 4 }}>{movie.name}</h4>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  {movie.releaseDate && <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>{new Date(movie.releaseDate).getFullYear()}</span>}
                  {movie.durationSeconds && (
                    <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))", display: "flex", alignItems: "center", gap: 3 }}>
                      <Clock style={{ width: 11, height: 11 }} />{Math.floor(movie.durationSeconds / 60)}m
                    </span>
                  )}
                  {movie.category && <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{movie.category}</span>}
                </div>
                {movie.progressSeconds && movie.durationSeconds ? (
                  <div style={{ marginTop: 6, height: 2, borderRadius: 1, background: "hsl(var(--secondary))", overflow: "hidden" }}>
                    <div style={{ height: "100%", background: "hsl(var(--primary))", width: `${(movie.progressSeconds / movie.durationSeconds) * 100}%` }} />
                  </div>
                ) : null}
              </div>
              {/* Favorite */}
              <button
                onClick={(e) => { e.stopPropagation(); toggleFavorite(e, movie); }}
                style={{ flexShrink: 0, width: 32, height: 32, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", border: "none", cursor: "pointer" }}
              >
                <Heart style={{ width: 16, height: 16, color: movie.isFavorite ? "hsl(var(--primary))" : "hsl(var(--muted-foreground))", fill: movie.isFavorite ? "currentColor" : "none" }} />
              </button>
            </div>
          ))}
        </div>

      ) : (
        // ── Desktop poster grid ──
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: "12px", paddingBottom: "16px" }}>
          {displayedMovies.map((movie, idx) => (
            <div
              key={movie.id}
              className="group cursor-pointer"
              onClick={() => setSelectedMovieId(movie.id)}
              style={{ animationDelay: `${idx * 30}ms` }}
            >
              <div className="relative aspect-[2/3] rounded-xl overflow-hidden mb-3 bg-secondary border border-transparent group-hover:border-primary/50 transition-all duration-300 shadow-md group-hover:shadow-[0_8px_30px_rgba(0,0,0,0.5)]">
                {movie.posterUrl ? (
                  <img src={movie.posterUrl} alt={movie.name} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" loading="lazy" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-card">
                    <Film className="w-12 h-12 text-muted-foreground/30" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <div
                  className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                  onClick={(e) => {
                    if ((movie as any).streamUrl) {
                      e.stopPropagation();
                      checkLock((movie as any).accountId, () => {
                        const playlist = {
                          items: displayedMovies.map((m: any) => ({ id: m.id, name: m.name, streamUrl: m.streamUrl, type: "movie", accountId: m.accountId })),
                          currentIndex: displayedMovies.findIndex((m: any) => m.id === movie.id),
                        };
                        sessionStorage.setItem("vodPlaylist", JSON.stringify(playlist));
                        navigate(`/player?url=${encodeURIComponent((movie as any).streamUrl)}&title=${encodeURIComponent(movie.name)}&type=movie&id=${movie.id}&resume=${(movie as any).progressSeconds ?? 0}&dur=${(movie as any).durationSeconds ?? 0}&from=/movies`);
                      });
                    }
                  }}
                >
                  <div className="w-14 h-14 rounded-full bg-primary flex items-center justify-center shadow-[0_0_20px_rgba(225,29,72,0.6)] transform scale-75 group-hover:scale-100 transition-transform duration-300 delay-75">
                    <Play className="w-6 h-6 text-white fill-current ml-1" />
                  </div>
                </div>
                <button
                  onClick={(e) => toggleFavorite(e, movie)}
                  className={`absolute top-3 right-3 p-2 rounded-full backdrop-blur-md transition-all duration-300 ${
                    movie.isFavorite
                      ? "bg-black/40 text-primary opacity-100"
                      : "bg-black/20 text-white/70 opacity-0 group-hover:opacity-100 hover:bg-black/50 hover:text-white"
                  }`}
                >
                  <Heart className={`w-4 h-4 ${movie.isFavorite ? "fill-current drop-shadow-[0_0_8px_rgba(225,29,72,0.8)]" : ""}`} />
                </button>
                {movie.progressSeconds && movie.durationSeconds ? (
                  <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-black/60 backdrop-blur-sm">
                    <div className="h-full bg-primary shadow-[0_0_10px_rgba(225,29,72,0.8)]" style={{ width: `${(movie.progressSeconds / movie.durationSeconds) * 100}%` }} />
                  </div>
                ) : null}
              </div>
              <h3 className="font-semibold text-sm line-clamp-1 group-hover:text-primary transition-colors pr-2" title={movie.name}>{movie.name}</h3>
              <div className="flex items-center gap-2 mt-1">
                {movie.releaseDate && <span className="text-xs text-muted-foreground">{new Date(movie.releaseDate).getFullYear()}</span>}
                {movie.releaseDate && movie.category && <span className="text-[10px] text-muted-foreground/50">•</span>}
                {movie.category && <span className="text-xs text-muted-foreground truncate">{movie.category}</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lock dialog — must be rendered for PIN prompt to appear */}
      {LockDialog}

      {/* ── Movie Detail Sheet ── */}
      <Sheet open={selectedMovieId !== null} onOpenChange={(open) => !open && setSelectedMovieId(null)}>
        <SheetContent className="w-full sm:max-w-xl md:max-w-2xl bg-background/95 backdrop-blur-xl border-l-border/50 p-0 overflow-y-auto">
          {selectedMovie && (
            <div className="relative min-h-full pb-20">
              <div className="h-96 relative">
                {selectedMovie.posterUrl ? (
                  <>
                    <div className="absolute inset-0 bg-cover bg-center opacity-30" style={{ backgroundImage: `url(${selectedMovie.posterUrl})` }} />
                    <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent" />
                  </>
                ) : (
                  <div className="absolute inset-0 bg-secondary" />
                )}
                <div className="absolute bottom-0 left-0 p-8 w-full flex items-end gap-6">
                  <div className="w-32 md:w-40 aspect-[2/3] rounded-xl overflow-hidden shadow-2xl shrink-0 border border-border/50 hidden sm:block">
                    {selectedMovie.posterUrl ? (
                      <img src={selectedMovie.posterUrl} alt={selectedMovie.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-card flex items-center justify-center">
                        <Film className="w-10 h-10 text-muted-foreground/30" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 pb-2">
                    <h2 className="text-3xl md:text-4xl font-bold mb-2 leading-tight drop-shadow-lg text-white">{selectedMovie.name}</h2>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium text-gray-300">
                      {selectedMovie.releaseDate && <span>{new Date(selectedMovie.releaseDate).getFullYear()}</span>}
                      {selectedMovie.durationSeconds && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-4 h-4" />
                          {Math.floor(selectedMovie.durationSeconds / 60)} min
                        </span>
                      )}
                      {selectedMovie.category && (
                        <span className="px-2 py-0.5 rounded bg-white/10 backdrop-blur-md">{selectedMovie.category}</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              <div className="px-8 mt-6 space-y-8">
                <div className="flex gap-3 flex-wrap">
                  {(selectedMovie as any).streamUrl ? (
                    <>
                      <Button size="lg" className="h-14 px-8 text-base shadow-[0_0_20px_rgba(225,29,72,0.4)]" onClick={() => {
                        checkLock((selectedMovie as any).accountId, () => {
                          const playlist = {
                            items: displayedMovies.map((m: any) => ({ id: m.id, name: m.name, streamUrl: m.streamUrl, type: "movie", accountId: m.accountId })),
                            currentIndex: displayedMovies.findIndex((m: any) => m.id === selectedMovie.id),
                          };
                          sessionStorage.setItem("vodPlaylist", JSON.stringify(playlist));
                          navigate(`/player?url=${encodeURIComponent((selectedMovie as any).streamUrl)}&title=${encodeURIComponent(selectedMovie.name)}&type=movie&id=${selectedMovie.id}&resume=${selectedMovie.progressSeconds ?? 0}&dur=${selectedMovie.durationSeconds ?? 0}&from=/movies`);
                        });
                      }}>
                        <Play className="w-5 h-5 mr-2 fill-current" />
                        {selectedMovie.progressSeconds ? "Resume" : "Play Movie"}
                      </Button>
                      {selectedMovie.progressSeconds ? (
                        <Button size="lg" variant="outline" className="h-14 px-5 text-sm bg-secondary/50 border-border/50 backdrop-blur-md" onClick={() => {
                          checkLock((selectedMovie as any).accountId, () => {
                            const playlist = {
                              items: displayedMovies.map((m: any) => ({ id: m.id, name: m.name, streamUrl: m.streamUrl, type: "movie", accountId: m.accountId })),
                              currentIndex: displayedMovies.findIndex((m: any) => m.id === selectedMovie.id),
                            };
                            sessionStorage.setItem("vodPlaylist", JSON.stringify(playlist));
                            navigate(`/player?url=${encodeURIComponent((selectedMovie as any).streamUrl)}&title=${encodeURIComponent(selectedMovie.name)}&type=movie&id=${selectedMovie.id}&resume=0&dur=${selectedMovie.durationSeconds ?? 0}&from=/movies`);
                          });
                        }}>
                          <Play className="w-4 h-4 mr-1.5" />
                          From Start
                        </Button>
                      ) : null}
                    </>
                  ) : (
                    <div className="flex items-center gap-3 h-14 px-5 rounded-lg bg-secondary/40 border border-border/40 text-sm text-muted-foreground">
                      <Link2 className="w-4 h-4 shrink-0" />
                      No stream URL — edit this movie to add one
                    </div>
                  )}
                  <Button
                    size="lg"
                    variant="outline"
                    className="h-14 w-14 p-0 bg-secondary/50 border-border/50 backdrop-blur-md"
                    onClick={(e) => toggleFavorite(e, selectedMovie)}
                  >
                    <Heart className={`w-6 h-6 ${selectedMovie.isFavorite ? "fill-primary text-primary" : ""}`} />
                  </Button>
                </div>
                {selectedMovie.progressSeconds && selectedMovie.durationSeconds ? (
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Resume playing</span>
                      <span className="font-medium">{Math.floor((selectedMovie.progressSeconds / selectedMovie.durationSeconds) * 100)}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-secondary overflow-hidden">
                      <div className="h-full bg-primary" style={{ width: `${(selectedMovie.progressSeconds / selectedMovie.durationSeconds) * 100}%` }} />
                    </div>
                  </div>
                ) : null}
                {selectedMovie.description && (
                  <div>
                    <h3 className="text-lg font-semibold mb-2">Synopsis</h3>
                    <p className="text-muted-foreground leading-relaxed">{selectedMovie.description}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* ── Add Movie Dialog ─────────────────────────────────────────────── */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md bg-background border-border/60">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Film className="w-5 h-5 text-primary" />
              Add Movie
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* Title */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Title <span className="text-primary">*</span></label>
              <Input
                placeholder="Movie name"
                value={addName}
                onChange={e => setAddName(e.target.value)}
                className="bg-card border-border/50 focus-visible:ring-primary"
              />
            </div>
            {/* Stream URL */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium flex items-center gap-2">
                <Link2 className="w-3.5 h-3.5" />
                Stream URL
                {addUrlType !== "unknown" && addUrl.trim() && (
                  <span className={`text-xs px-2 py-0.5 rounded-full border font-semibold ${urlTypeBadgeClass(addUrlType)}`}>
                    {urlTypeLabel(addUrlType)}
                  </span>
                )}
              </label>
              <Input
                placeholder="https://... or youtube.com/watch?v=..."
                value={addUrl}
                onChange={e => setAddUrl(e.target.value)}
                className="bg-card border-border/50 focus-visible:ring-primary font-mono text-sm"
              />
            </div>
            {/* Category */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Category</label>
              <Input
                placeholder="e.g. Action, Drama..."
                value={addCategory}
                onChange={e => setAddCategory(e.target.value)}
                className="bg-card border-border/50 focus-visible:ring-primary"
              />
            </div>
            {/* Poster URL */}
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
              onClick={handleAddMovie}
              disabled={!addName.trim() || addSubmitting}
              className="bg-primary hover:bg-primary/90"
            >
              {addSubmitting ? "Adding..." : "Add Movie"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
