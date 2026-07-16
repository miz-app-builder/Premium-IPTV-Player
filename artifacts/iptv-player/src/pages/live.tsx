import { useState, useMemo } from "react";
import { Link } from "wouter";
import { 
  useListChannels, 
  useListChannelCategories, 
  useAddFavorite, 
  useRemoveFavorite,
  getListChannelsQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Search, Tv, Heart, Play } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";

export default function LivePage() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>(undefined);
  
  // Debounce search
  useState(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 500);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: categoriesData } = useListChannelCategories();
  
  const queryParams = useMemo(() => ({
    search: debouncedSearch || undefined,
    category: selectedCategory,
    limit: 100
  }), [debouncedSearch, selectedCategory]);

  const { data: channelsData, isLoading } = useListChannels(queryParams);
  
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
    e.preventDefault(); // Prevent navigating to player
    if (channel.isFavorite) {
      removeFavorite.mutate({ data: { itemType: 'channel', itemId: channel.id } });
    } else {
      addFavorite.mutate({ data: { itemType: 'channel', itemId: channel.id } });
    }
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
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${selectedCategory === cat.name ? 'bg-black/20 text-white' : 'bg-background text-muted-foreground'}`}>
                  {cat.count}
                </span>
              </button>
            ))}
          </div>
        </ScrollArea>
      </div>

      {/* ── Mobile: sticky bar — pills + search always visible ── */}
      <div className="md:hidden sticky top-14 z-40 bg-background/95 backdrop-blur-sm -mx-4 px-4 border-b border-border/30 pb-3">
        {/* Category pills */}
        <div className="flex gap-2 overflow-x-auto scrollbar-none pt-3 pb-2">
          <button
            onClick={() => setSelectedCategory(undefined)}
            className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium transition-all ${
              !selectedCategory
                ? "bg-primary text-primary-foreground shadow-[0_0_12px_rgba(225,29,72,0.4)]"
                : "bg-secondary/60 text-muted-foreground"
            }`}
          >
            All
          </button>
          {categoriesData?.map(cat => (
            <button
              key={cat.name}
              onClick={() => setSelectedCategory(cat.name)}
              className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium transition-all ${
                selectedCategory === cat.name
                  ? "bg-primary text-primary-foreground shadow-[0_0_12px_rgba(225,29,72,0.4)]"
                  : "bg-secondary/60 text-muted-foreground"
              }`}
            >
              {cat.name || 'Other'}
            </button>
          ))}
        </div>
        {/* Search */}
        <div className="relative mt-2">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search channels..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-11 pl-11 bg-card border-border/50 rounded-xl focus-visible:ring-primary shadow-sm text-sm"
          />
        </div>
      </div>

      {/* Main Channel Grid */}
      <div className="flex-1 flex flex-col min-w-0 mt-4 md:mt-0">
        {/* Desktop-only search bar */}
        <div className="hidden md:block mb-6 relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <Input 
            placeholder="Search channels..." 
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-14 pl-12 bg-card border-border/50 text-lg rounded-xl focus-visible:ring-primary shadow-sm"
          />
        </div>

        <div className="flex-1 overflow-y-auto pr-0 md:pr-4 md:-mr-4">
          {isLoading ? (
            <div className="grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" style={{ display: 'grid', gap: '16px' }}>
              {[...Array(16)].map((_, i) => (
                <div key={i} className="h-24 rounded-xl bg-card border border-border/50 animate-pulse p-4 flex items-center gap-4">
                  <div className="w-16 h-16 bg-secondary rounded-lg shrink-0" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 bg-secondary rounded w-3/4" />
                    <div className="h-3 bg-secondary rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : !channelsData?.items.length ? (
            <div className="flex flex-col items-center justify-center h-[50vh] text-center">
              <Tv className="w-16 h-16 text-muted-foreground/30 mb-4" />
              <h3 className="text-2xl font-bold text-foreground mb-2">No channels found</h3>
              <p className="text-muted-foreground">Try adjusting your search or category filter.</p>
            </div>
          ) : (
            <div className="grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" style={{ display: 'grid', gap: '16px', paddingBottom: '32px' }}>
              {channelsData.items.map(channel => (
                <Link key={channel.id} href={`/player?url=${encodeURIComponent(channel.streamUrl)}&title=${encodeURIComponent(channel.name)}&type=channel`}>
                  <div className="group relative bg-card border border-border/50 hover:border-primary/50 hover:bg-secondary/30 rounded-xl p-4 transition-all duration-300 cursor-pointer flex items-center gap-4 hover:shadow-[0_4px_20px_rgba(0,0,0,0.4)]">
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
