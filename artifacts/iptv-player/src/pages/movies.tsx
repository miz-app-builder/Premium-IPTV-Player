import { useState, useMemo, useEffect } from "react";
import { Link } from "wouter";
import { 
  useListMovies, 
  useListMovieCategories, 
  useAddFavorite, 
  useRemoveFavorite,
  getListMoviesQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Search, Film, Heart, Play, Filter, Clock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";

export default function MoviesPage() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>(undefined);
  const [selectedMovieId, setSelectedMovieId] = useState<number | null>(null);
  
  // Use a ref for the timer to avoid recreating the effect
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 500);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: categoriesData } = useListMovieCategories();
  
  const queryParams = useMemo(() => ({
    search: debouncedSearch || undefined,
    category: selectedCategory,
    limit: 50 // In a real app we'd use infinite scrolling here
  }), [debouncedSearch, selectedCategory]);

  const { data: moviesData, isLoading } = useListMovies(queryParams);
  
  const queryClient = useQueryClient();
  const { toast } = useToast();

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
      removeFavorite.mutate({ data: { itemType: 'movie', itemId: movie.id } });
    } else {
      addFavorite.mutate({ data: { itemType: 'movie', itemId: movie.id } });
    }
  };

  const selectedMovie = useMemo(() => 
    moviesData?.items.find(m => m.id === selectedMovieId), 
  [moviesData, selectedMovieId]);

  return (
    <div className="space-y-4 md:space-y-6 animate-in fade-in duration-500">
      {/* Header & Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div className="hidden md:block">
          <h1 className="text-3xl font-bold tracking-tight">Movies</h1>
          <p className="text-muted-foreground mt-1">Explore your VOD library</p>
        </div>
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
            ) : !moviesData?.items.length ? (
              <div className="flex flex-col items-center justify-center h-[40vh] text-center">
                <Film className="w-16 h-16 text-muted-foreground/30 mb-4" />
                <h3 className="text-2xl font-bold text-foreground mb-2">No movies found</h3>
                <p className="text-muted-foreground">Try adjusting your search or category filter.</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '12px', paddingBottom: '16px' }}>
                {moviesData.items.map((movie, idx) => (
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
                      
                      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                        <div className="w-14 h-14 rounded-full bg-primary flex items-center justify-center shadow-[0_0_20px_rgba(225,29,72,0.6)] transform scale-75 group-hover:scale-100 transition-transform duration-300 delay-75">
                          <Play className="w-6 h-6 text-white fill-current ml-1" />
                        </div>
                      </div>

                      <button 
                        onClick={(e) => toggleFavorite(e, movie)}
                        className={`absolute top-3 right-3 p-2 rounded-full backdrop-blur-md transition-all duration-300 ${
                          movie.isFavorite 
                            ? 'bg-black/40 text-primary opacity-100' 
                            : 'bg-black/20 text-white/70 opacity-0 group-hover:opacity-100 hover:bg-black/50 hover:text-white'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${movie.isFavorite ? 'fill-current drop-shadow-[0_0_8px_rgba(225,29,72,0.8)]' : ''}`} />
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
      </div>

      {/* Detail Sheet */}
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
                <div className="flex gap-4">
                  <Link href={`/player?url=${encodeURIComponent(selectedMovie.streamUrl)}&title=${encodeURIComponent(selectedMovie.name)}&type=movie`}>
                    <Button size="lg" className="h-14 px-8 text-base shadow-[0_0_20px_rgba(225,29,72,0.4)]">
                      <Play className="w-5 h-5 mr-2 fill-current" /> 
                      {selectedMovie.progressSeconds ? "Resume" : "Play Movie"}
                    </Button>
                  </Link>
                  <Button 
                    size="lg" 
                    variant="outline" 
                    className="h-14 w-14 p-0 bg-secondary/50 border-border/50 backdrop-blur-md"
                    onClick={(e) => toggleFavorite(e, selectedMovie)}
                  >
                    <Heart className={`w-6 h-6 ${selectedMovie.isFavorite ? 'fill-primary text-primary' : ''}`} />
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
                    <p className="text-muted-foreground leading-relaxed">
                      {selectedMovie.description}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
