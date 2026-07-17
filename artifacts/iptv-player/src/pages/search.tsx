import { useState, useMemo, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import { useGlobalSearch, getGlobalSearchQueryKey } from "@workspace/api-client-react";
import { Search as SearchIcon, Tv, Film, Clapperboard, Play, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const RECENT_SEARCHES_KEY = "recentSearches";
const MAX_RECENT = 10;

function loadRecentSearches(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) ?? "[]");
  } catch {
    return [];
  }
}

function saveRecentSearch(q: string) {
  const trimmed = q.trim();
  if (!trimmed) return;
  const existing = loadRecentSearches();
  // Remove duplicates (case-insensitive)
  const filtered = existing.filter(s => s.toLowerCase() !== trimmed.toLowerCase());
  const updated = [trimmed, ...filtered].slice(0, MAX_RECENT);
  localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
}

function removeRecentSearch(q: string) {
  const existing = loadRecentSearches();
  const updated = existing.filter(s => s.toLowerCase() !== q.toLowerCase());
  localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
}

function clearRecentSearches() {
  localStorage.removeItem(RECENT_SEARCHES_KEY);
}

export default function SearchPage() {
  const [, navigate] = useLocation();
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"all" | "channel" | "movie" | "series">("all");
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 500);
    return () => clearTimeout(timer);
  }, [query]);

  // Save search to localStorage when debounced query changes and length > 1
  useEffect(() => {
    if (debouncedQuery.length > 1) {
      saveRecentSearch(debouncedQuery);
      setRecentSearches(loadRecentSearches());
    }
  }, [debouncedQuery]);

  const searchParams = useMemo(() => ({
    q: debouncedQuery,
    type: activeTab === "all" ? undefined : activeTab,
    limit: 50
  }), [debouncedQuery, activeTab]);

  const { data, isLoading } = useGlobalSearch(searchParams, {
    query: { enabled: debouncedQuery.length >= 2, queryKey: getGlobalSearchQueryKey(searchParams) }
  });

  const getIcon = (type: string) => {
    switch(type) {
      case 'channel': return <Tv className="w-5 h-5" />;
      case 'movie': return <Film className="w-5 h-5" />;
      case 'series': return <Clapperboard className="w-5 h-5" />;
      default: return <SearchIcon className="w-5 h-5" />;
    }
  };

  // Navigate to player or detail page on result click
  const handleResultClick = useCallback((result: any) => {
    if (result.type === "channel" && result.streamUrl) {
      // Build a minimal single-item playlist so prev/next still works
      sessionStorage.setItem(
        "channelPlaylist",
        JSON.stringify({
          items: [{ id: result.id, name: result.name, streamUrl: result.streamUrl, type: "channel" }],
          currentIndex: 0,
        }),
      );
      navigate(
        `/player?url=${encodeURIComponent(result.streamUrl)}&title=${encodeURIComponent(result.name)}&type=channel&id=${result.id}&from=/search`,
      );
    } else if (result.type === "movie" && result.streamUrl) {
      navigate(
        `/player?url=${encodeURIComponent(result.streamUrl)}&title=${encodeURIComponent(result.name)}&type=movie&id=${result.id}&from=/search`,
      );
    } else if (result.type === "series") {
      navigate("/series");
    } else {
      // Fallback for items without streamUrl — go to the list page
      navigate(result.type === "channel" ? "/live" : `/${result.type}s`);
    }
  }, [navigate]);

  const handleRecentChipClick = (s: string) => {
    setQuery(s);
  };

  const handleRemoveRecent = (e: React.MouseEvent, s: string) => {
    e.stopPropagation();
    removeRecentSearch(s);
    setRecentSearches(loadRecentSearches());
  };

  const handleClearAll = () => {
    clearRecentSearches();
    setRecentSearches([]);
  };

  const showRecentSearches = query.length === 0 && recentSearches.length > 0;

  return (
    <div className="flex flex-col animate-in fade-in duration-500">
      <div className="max-w-3xl mx-auto w-full mb-8">
        <h1 className="text-3xl font-bold tracking-tight mb-6 text-center">What do you want to watch?</h1>
        <div className="relative">
          <SearchIcon className="absolute left-6 top-1/2 -translate-y-1/2 w-6 h-6 text-muted-foreground" />
          <Input 
            placeholder="Search channels, movies, and series..." 
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full h-16 pl-16 pr-6 bg-card border-border/50 text-xl rounded-full focus-visible:ring-primary shadow-lg shadow-black/10"
            autoFocus
          />
        </div>
      </div>

      {/* Recent Searches — shown when input is empty */}
      {showRecentSearches && (
        <div className="max-w-3xl mx-auto w-full mb-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Recent Searches</h2>
            <button
              onClick={handleClearAll}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Clear All
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {recentSearches.map((s) => (
              <button
                key={s}
                onClick={() => handleRecentChipClick(s)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-secondary border border-border/50 hover:border-primary/50 hover:bg-secondary/80 transition-all text-sm font-medium group"
              >
                <SearchIcon className="w-3 h-3 text-muted-foreground" />
                <span>{s}</span>
                <span
                  onClick={(e) => handleRemoveRecent(e, s)}
                  className="ml-1 rounded-full p-0.5 hover:bg-muted-foreground/20 transition-colors cursor-pointer"
                  role="button"
                  aria-label={`Remove ${s}`}
                >
                  <X className="w-3 h-3 text-muted-foreground" />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {debouncedQuery.length >= 2 && (
        <div className="flex flex-col">
          <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="flex flex-col">
            <div className="flex justify-center mb-6">
              <TabsList className="bg-secondary/50 p-1 rounded-full">
                <TabsTrigger value="all" className="rounded-full px-6">All Results</TabsTrigger>
                <TabsTrigger value="channel" className="rounded-full px-6">Live TV</TabsTrigger>
                <TabsTrigger value="movie" className="rounded-full px-6">Movies</TabsTrigger>
                <TabsTrigger value="series" className="rounded-full px-6">Series</TabsTrigger>
              </TabsList>
            </div>

            <ScrollArea className="px-4 max-w-7xl mx-auto w-full">
              {isLoading ? (
                <div className="space-y-4 max-w-4xl mx-auto">
                  {[...Array(6)].map((_, i) => (
                    <div key={i} className="h-20 bg-card border border-border/50 rounded-xl animate-pulse" />
                  ))}
                </div>
              ) : !data?.results.length ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <SearchIcon className="w-16 h-16 text-muted-foreground/30 mb-4" />
                  <h3 className="text-2xl font-bold text-foreground mb-2">No results found</h3>
                  <p className="text-muted-foreground">We couldn't find anything matching "{debouncedQuery}".</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pb-12">
                  {data.results.map((result) => (
                    <div
                      key={`${result.type}-${result.id}`}
                      onClick={() => handleResultClick(result)}
                      className="cursor-pointer"
                    >
                      <div className="group flex items-center gap-4 p-4 rounded-xl bg-card border border-border/30 hover:border-primary/50 hover:bg-secondary/30 transition-all cursor-pointer">
                        <div className="w-16 h-16 rounded-lg bg-secondary flex items-center justify-center shrink-0 overflow-hidden relative">
                          {result.posterUrl ? (
                            <img src={result.posterUrl} alt={result.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform" />
                          ) : (
                            getIcon(result.type)
                          )}
                          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <Play className="w-5 h-5 text-white fill-current ml-0.5" />
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="font-semibold truncate group-hover:text-primary transition-colors text-base">{result.name}</h4>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="px-1.5 py-0.5 rounded bg-secondary text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                              {result.type === "channel" ? "live" : result.type}
                            </span>
                            {result.category && (
                              <span className="text-xs text-muted-foreground truncate">{result.category}</span>
                            )}
                          </div>
                        </div>
                        {(result.type === "channel" || result.type === "movie") && result.streamUrl && (
                          <Play className="w-5 h-5 text-primary opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </Tabs>
        </div>
      )}

      {debouncedQuery.length < 2 && (
        <div className="flex-1 flex items-center justify-center pb-20">
          <div className="text-center text-muted-foreground">
            <SearchIcon className="w-16 h-16 opacity-20 mx-auto mb-4" />
            <p>Type at least 2 characters to search across all your playlists.</p>
          </div>
        </div>
      )}
    </div>
  );
}
