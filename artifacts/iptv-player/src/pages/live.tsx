import { useState, useMemo, useEffect } from "react";
import { Link } from "wouter";
import { 
  useListChannels, 
  useListChannelCategories, 
  useAddFavorite, 
  useRemoveFavorite,
  getListChannelsQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Search, Tv, Heart, Play, ChevronDown, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";

export default function LivePage() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>(undefined);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  // Debounce search for API calls
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: categoriesData } = useListChannelCategories();
  
  const queryParams = useMemo(() => ({
    category: selectedCategory,
    limit: 200
  }), [selectedCategory]);

  const { data: channelsData, isLoading } = useListChannels(queryParams);

  // Client-side filtering: favorites + instant search
  const displayedChannels = useMemo(() => {
    if (!channelsData?.items) return [];
    let items = channelsData.items;
    if (showFavoritesOnly) items = items.filter(ch => ch.isFavorite);
    if (search.trim()) {
      const q = search.toLowerCase();
      items = items.filter(ch =>
        ch.name.toLowerCase().includes(q) ||
        (ch.groupTitle?.toLowerCase().includes(q))
      );
    }
    return items;
  }, [channelsData?.items, showFavoritesOnly, search]);
  
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const addFavorite = useAddFavorite({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListChannelsQueryKey() });
        toast({ title: "Added to favorites" });
      }
    }
  });

  const removeFavorite = useRemoveFavorite({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListChannelsQueryKey() });
        toast({ title: "Removed from favorites" });
      }
    }
  });

  const toggleFavorite = (e: React.MouseEvent, channel: any) => {
    e.preventDefault();
    if (channel.isFavorite) {
      removeFavorite.mutate({ data: { itemType: 'channel', itemId: channel.id } });
    } else {
      addFavorite.mutate({ data: { itemType: 'channel', itemId: channel.id } });
    }
  };

  const toggleMobileSearch = () => {
    if (mobileSearchOpen) setSearch("");
    setMobileSearchOpen(prev => !prev);
  };

  return (
    <div className="flex flex-col md:flex-row md:h-[calc(100vh-4rem)] gap-4 md:gap-8 animate-in fade-in duration-500">

      {/* ── Desktop: vertical category sidebar ── */}
      <div className="hidden md:flex w-64 flex-col shrink-0">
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
                <span className="truncate pr-2">{cat.name || 'Uncategorized'}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full shrink-0 ${selectedCategory === cat.name ? 'bg-black/20 text-white' : 'bg-background text-muted-foreground'}`}>
                  {cat.count}
                </span>
              </button>
            ))}
          </div>
        </ScrollArea>
      </div>

      {/* ── Mobile: sticky bar — dropdown + favorites + search ── */}
      <div className="md:hidden sticky top-14 z-40 bg-background/95 backdrop-blur-sm -mx-4 px-4 border-b border-border/30 pt-3 pb-3">

        {/* Row: [Category Dropdown] [♥] [🔍] */}
        <div className="flex items-center gap-2">

          {/* Category dropdown */}
          <div className="relative flex-1 min-w-0">
            <select
              value={selectedCategory ?? ""}
              onChange={(e) => {
                setSelectedCategory(e.target.value || undefined);
                setShowFavoritesOnly(false);
              }}
              className="w-full h-10 rounded-xl border text-sm pl-3 pr-8 appearance-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary truncate"
              style={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border) / 0.5)', color: 'hsl(var(--foreground))' }}
            >
              <option value="">All Channels</option>
              {categoriesData?.map(cat => (
                <option key={cat.name} value={cat.name}>{cat.name || 'Other'}</option>
              ))}
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          </div>

          {/* Favorites toggle */}
          <button
            onClick={() => {
              setShowFavoritesOnly(prev => !prev);
              setSelectedCategory(undefined);
            }}
            className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center border transition-all duration-200 ${
              showFavoritesOnly
                ? 'bg-primary border-primary text-primary-foreground shadow-[0_0_12px_rgba(225,29,72,0.4)]'
                : 'border-border/50 text-muted-foreground hover:text-foreground'
            }`}
            style={!showFavoritesOnly ? { background: 'hsl(var(--card))' } : {}}
            title="Favorites"
          >
            <Heart className={`w-4 h-4 ${showFavoritesOnly ? 'fill-current' : ''}`} />
          </button>

          {/* Search toggle */}
          <button
            onClick={toggleMobileSearch}
            className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center border transition-all duration-200 ${
              mobileSearchOpen
                ? 'bg-primary border-primary text-primary-foreground shadow-[0_0_12px_rgba(225,29,72,0.4)]'
                : 'border-border/50 text-muted-foreground hover:text-foreground'
            }`}
            style={!mobileSearchOpen ? { background: 'hsl(var(--card))' } : {}}
            title="Search"
          >
            {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
          </button>
        </div>

        {/* Search input — slides in when open */}
        {mobileSearchOpen && (
          <div className="relative mt-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Search channels..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 pl-10 pr-4 rounded-xl text-sm focus-visible:ring-primary"
              style={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border) / 0.5)' }}
              autoFocus
            />
          </div>
        )}
      </div>

      {/* ── Main Channel Grid ── */}
      <div className="flex-1 flex flex-col min-w-0 mt-4 md:mt-0">

        {/* Desktop search bar */}
        <div className="hidden md:block mb-6 relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <Input 
            placeholder="Search channels..." 
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-14 pl-12 bg-card border-border/50 text-lg rounded-xl focus-visible:ring-primary shadow-sm"
          />
        </div>

        {/* Active filters badge row (mobile only) */}
        {showFavoritesOnly && (
          <div className="md:hidden flex items-center gap-2 mb-3">
            <span className="text-xs text-muted-foreground">Showing:</span>
            <span className="inline-flex items-center gap-1 text-xs bg-primary/10 text-primary border border-primary/20 rounded-full px-2.5 py-1 font-medium">
              <Heart className="w-3 h-3 fill-current" /> Favorites
            </span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto pr-0 md:pr-4 md:-mr-4">
          {isLoading ? (
            <div className="grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" style={{ display: 'grid', gap: '16px' }}>
              {[...Array(12)].map((_, i) => (
                <div key={i} className="h-24 rounded-xl bg-card border border-border/50 animate-pulse p-4 flex items-center gap-4">
                  <div className="w-16 h-16 bg-secondary rounded-lg shrink-0" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 bg-secondary rounded w-3/4" />
                    <div className="h-3 bg-secondary rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : !displayedChannels.length ? (
            <div className="flex flex-col items-center justify-center h-[50vh] text-center">
              {showFavoritesOnly ? (
                <>
                  <Heart className="w-16 h-16 text-muted-foreground/30 mb-4" />
                  <h3 className="text-2xl font-bold text-foreground mb-2">No favorites yet</h3>
                  <p className="text-muted-foreground">Tap the heart on any channel to add it here.</p>
                </>
              ) : (
                <>
                  <Tv className="w-16 h-16 text-muted-foreground/30 mb-4" />
                  <h3 className="text-2xl font-bold text-foreground mb-2">No channels found</h3>
                  <p className="text-muted-foreground">Try adjusting your search or category filter.</p>
                </>
              )}
            </div>
          ) : (
            <div className="grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" style={{ display: 'grid', gap: '16px', paddingBottom: '32px' }}>
              {displayedChannels.map(channel => (
                <Link key={channel.id} href={`/player?url=${encodeURIComponent(channel.streamUrl)}&title=${encodeURIComponent(channel.name)}&type=channel`}>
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
                    </div>
                    
                    <button 
                      onClick={(e) => toggleFavorite(e, channel)}
                      className={`absolute top-4 right-4 p-2 rounded-full transition-all duration-300 ${
                        channel.isFavorite 
                          ? 'opacity-100 text-primary hover:bg-primary/10' 
                          : 'opacity-0 group-hover:opacity-100 text-muted-foreground hover:bg-secondary hover:text-white'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${channel.isFavorite ? 'fill-current drop-shadow-[0_0_8px_rgba(225,29,72,0.8)]' : ''}`} />
                    </button>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
