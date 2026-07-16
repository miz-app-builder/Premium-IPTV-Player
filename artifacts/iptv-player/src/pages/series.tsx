import { useState, useMemo, useEffect } from "react";
import { Link } from "wouter";
import { 
  useListSeries, 
  useListSeriesCategories,
  useGetSeriesById,
  useListSeasons,
  useListEpisodes,
  useAddFavorite, 
  useRemoveFavorite,
  getListSeriesQueryKey,
  getGetSeriesByIdQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Search, Clapperboard, Heart, Play, Layers, Clock, CheckCircle2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function SeriesPage() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>(undefined);
  const [selectedSeriesId, setSelectedSeriesId] = useState<number | null>(null);
  
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 500);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: categoriesData } = useListSeriesCategories();
  
  const queryParams = useMemo(() => ({
    search: debouncedSearch || undefined,
    category: selectedCategory,
    limit: 50
  }), [debouncedSearch, selectedCategory]);

  const { data: seriesData, isLoading } = useListSeries(queryParams);
  
  const queryClient = useQueryClient();
  const { toast } = useToast();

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
      removeFavorite.mutate({ data: { itemType: 'series', itemId: series.id } });
    } else {
      addFavorite.mutate({ data: { itemType: 'series', itemId: series.id } });
    }
  };

  return (
    <div className="space-y-4 md:space-y-6 animate-in fade-in duration-500">
      {/* Header & Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div className="hidden md:block">
          <h1 className="text-3xl font-bold tracking-tight">TV Series</h1>
          <p className="text-muted-foreground mt-1">Binge your favorite shows</p>
        </div>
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

      {/* Category pills — sticky on mobile so filter is always visible while scrolling */}
      <div className="sticky top-14 z-40 bg-background/95 backdrop-blur-sm -mx-4 px-4 pt-2 md:static md:bg-transparent md:mx-0 md:px-0 md:pt-0 flex gap-2 overflow-x-auto pb-2 scrollbar-none border-b border-border/50 mb-4 md:mb-6">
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
            {cat.name || 'Other'}
            <span className="ml-1.5 text-[10px] opacity-60">({cat.count})</span>
          </button>
        ))}
      </div>

      <div>
          {isLoading ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '12px' }}>
                {[...Array(18)].map((_, i) => (
                  <div key={i} className="space-y-3">
                    <div className="aspect-[2/3] rounded-xl bg-card border border-border/50 animate-pulse" />
                    <div className="h-4 bg-secondary rounded w-3/4 animate-pulse" />
                    <div className="h-3 bg-secondary rounded w-1/2 animate-pulse" />
                  </div>
                ))}
              </div>
            ) : !seriesData?.items.length ? (
              <div className="flex flex-col items-center justify-center h-[40vh] text-center">
                <Clapperboard className="w-16 h-16 text-muted-foreground/30 mb-4" />
                <h3 className="text-2xl font-bold text-foreground mb-2">No series found</h3>
                <p className="text-muted-foreground">Try adjusting your search or category filter.</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '12px', paddingBottom: '16px' }}>
                {seriesData.items.map((series, idx) => (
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
                      
                      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                        <div className="py-2 px-4 rounded-full bg-primary/90 text-white font-medium shadow-[0_0_20px_rgba(225,29,72,0.6)] transform translate-y-4 group-hover:translate-y-0 transition-transform duration-300 backdrop-blur-sm">
                          Episodes
                        </div>
                      </div>

                      <button 
                        onClick={(e) => toggleFavorite(e, series)}
                        className={`absolute top-3 right-3 p-2 rounded-full backdrop-blur-md transition-all duration-300 z-10 ${
                          series.isFavorite 
                            ? 'bg-black/40 text-primary opacity-100' 
                            : 'bg-black/20 text-white/70 opacity-0 group-hover:opacity-100 hover:bg-black/50 hover:text-white'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${series.isFavorite ? 'fill-current drop-shadow-[0_0_8px_rgba(225,29,72,0.8)]' : ''}`} />
                      </button>

                      {series.seasonCount ? (
                        <div className="absolute bottom-3 left-3 px-2 py-1 rounded bg-black/60 backdrop-blur-md text-[10px] font-bold text-white uppercase tracking-wider flex items-center gap-1 border border-white/10">
                          <Layers className="w-3 h-3" />
                          {series.seasonCount} {series.seasonCount === 1 ? 'Season' : 'Seasons'}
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
      </div>

      <SeriesDetailSheet 
        id={selectedSeriesId} 
        open={selectedSeriesId !== null} 
        onOpenChange={(open) => !open && setSelectedSeriesId(null)}
        onToggleFavorite={toggleFavorite}
      />
    </div>
  );
}

function SeriesDetailSheet({ id, open, onOpenChange, onToggleFavorite }: any) {
  const { data: series, isLoading } = useGetSeriesById(id as number, {
    query: { enabled: id !== null, queryKey: getGetSeriesByIdQueryKey(id as number) }
  });
  
  const { data: seasons } = useListSeasons(id as number, {
    query: { enabled: id !== null }
  });

  const [selectedSeasonNum, setSelectedSeasonNum] = useState<number | undefined>(undefined);
  
  // Set default selected season when seasons load
  useEffect(() => {
    if (seasons && seasons.length > 0 && !selectedSeasonNum) {
      setSelectedSeasonNum(seasons[0].seasonNum);
    }
  }, [seasons]);

  // Handle sheet close correctly
  useEffect(() => {
    if (!open) {
      setTimeout(() => setSelectedSeasonNum(undefined), 300); // clear after animation
    }
  }, [open]);

  const { data: episodes, isLoading: isLoadingEpisodes } = useListEpisodes(
    id as number, 
    selectedSeasonNum as number, 
    { query: { enabled: id !== null && selectedSeasonNum !== undefined } }
  );

  return (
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
                  <Button 
                    size="sm" 
                    variant="outline" 
                    className={`h-10 px-4 bg-secondary/50 border-border/50 backdrop-blur-md ${series.isFavorite ? 'text-primary border-primary/50' : ''}`}
                    onClick={(e) => onToggleFavorite(e, series)}
                  >
                    <Heart className={`w-4 h-4 mr-2 ${series.isFavorite ? 'fill-current' : ''}`} />
                    {series.isFavorite ? 'In Favorites' : 'Add to Favorites'}
                  </Button>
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
                      episodes.map(episode => (
                        <Link 
                          key={episode.id} 
                          href={`/player?url=${encodeURIComponent(episode.streamUrl)}&title=${encodeURIComponent(`${series.name} - ${episode.name || `Episode ${episode.episodeNum}`}`)}&type=episode`}
                        >
                          <div className="group flex items-center gap-4 p-4 rounded-xl bg-card border border-border/30 hover:border-primary/50 hover:bg-secondary/30 transition-all cursor-pointer">
                            <div className="w-12 h-12 rounded-lg bg-secondary/80 flex flex-col items-center justify-center shrink-0 group-hover:bg-primary/20 transition-colors">
                              <span className="text-[10px] font-bold text-muted-foreground uppercase leading-none mb-1 group-hover:text-primary/70">Ep</span>
                              <span className="text-lg font-bold leading-none group-hover:text-primary">{episode.episodeNum}</span>
                            </div>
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
                                  <span className="flex items-center gap-1 text-primary">
                                    <Play className="w-3 h-3 fill-current" /> 
                                    {Math.floor((episode.progressSeconds / episode.durationSeconds) * 100)}% played
                                  </span>
                                ) : null}
                              </div>
                            </div>
                            <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all scale-75 group-hover:scale-100">
                              <Play className="w-4 h-4 text-foreground ml-0.5" />
                            </div>
                          </div>
                        </Link>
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
  );
}
