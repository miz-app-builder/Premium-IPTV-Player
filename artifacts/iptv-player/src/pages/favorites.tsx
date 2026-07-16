import { useState } from "react";
import { Link } from "wouter";
import { useListFavorites, useRemoveFavorite, getListFavoritesQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Heart, Tv, Film, Clapperboard, Play, Trash2 } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";

export default function FavoritesPage() {
  const [activeTab, setActiveTab] = useState<"channel" | "movie" | "series">("channel");
  
  const { data: favorites, isLoading } = useListFavorites({
    itemType: activeTab
  });

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const removeFavorite = useRemoveFavorite({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListFavoritesQueryKey() });
        toast({ title: "Removed from favorites" });
      }
    }
  });

  const handleRemove = (e: React.MouseEvent, favoriteId: number) => {
    e.preventDefault();
    removeFavorite.mutate({ id: favoriteId });
  };

  const getHref = (fav: any) => {
    if (fav.itemType === 'channel' && fav.channel) {
      return `/player?url=${encodeURIComponent(fav.channel.streamUrl)}&title=${encodeURIComponent(fav.channel.name)}&type=channel`;
    }
    if (fav.itemType === 'movie' && fav.movie) {
      return `/player?url=${encodeURIComponent(fav.movie.streamUrl)}&title=${encodeURIComponent(fav.movie.name)}&type=movie&from=/favorites`;
    }
    return '/series'; // Series opens the sheet, simplistic routing for now
  };

  return (
    <div className="flex flex-col animate-in fade-in duration-500">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
          <Heart className="w-8 h-8 text-primary fill-primary shadow-[0_0_15px_rgba(225,29,72,0.5)] rounded-full" />
          My Favorites
        </h1>
        <p className="text-muted-foreground mt-2">Your hand-picked collection.</p>
      </div>

      <div className="flex flex-col">
        <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="flex flex-col">
          <TabsList className="bg-secondary/50 p-1 w-full max-w-md mb-6 grid grid-cols-3">
            <TabsTrigger value="channel" className="flex items-center gap-2"><Tv className="w-4 h-4"/> Channels</TabsTrigger>
            <TabsTrigger value="movie" className="flex items-center gap-2"><Film className="w-4 h-4"/> Movies</TabsTrigger>
            <TabsTrigger value="series" className="flex items-center gap-2"><Clapperboard className="w-4 h-4"/> Series</TabsTrigger>
          </TabsList>

          <ScrollArea className="pr-4 -mr-4 pb-8">
            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="h-24 bg-card border border-border/50 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : !favorites?.length ? (
              <div className="flex flex-col items-center justify-center py-20 text-center bg-card/30 rounded-2xl border border-dashed border-border/50">
                <Heart className="w-16 h-16 text-muted-foreground/30 mb-4" />
                <h3 className="text-2xl font-bold text-foreground mb-2">No favorites yet</h3>
                <p className="text-muted-foreground max-w-md">
                  When you find a {activeTab} you love, click the heart icon to save it here for quick access.
                </p>
                <Link href={activeTab === 'channel' ? '/live' : `/${activeTab}s`}>
                  <Button variant="outline" className="mt-6">Browse {activeTab}s</Button>
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 pb-12">
                {favorites.map((fav) => {
                  const item = fav.channel || fav.movie || fav.series;
                  if (!item) return null;
                  
                  return (
                    <Link key={fav.id} href={getHref(fav)}>
                      <div className="group relative bg-card border border-border/50 hover:border-primary/50 hover:bg-secondary/30 rounded-xl p-4 transition-all duration-300 cursor-pointer flex items-center gap-4 hover:shadow-[0_4px_20px_rgba(0,0,0,0.4)]">
                        <div className="w-16 h-20 rounded-lg bg-secondary flex items-center justify-center shrink-0 overflow-hidden relative shadow-inner">
                          {(fav.channel?.logoUrl || fav.movie?.posterUrl || fav.series?.posterUrl) ? (
                            <img src={(fav.channel?.logoUrl || fav.movie?.posterUrl || fav.series?.posterUrl)!} alt={item.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform" />
                          ) : (
                            activeTab === 'channel' ? <Tv className="w-6 h-6 text-muted-foreground" /> :
                            activeTab === 'movie' ? <Film className="w-6 h-6 text-muted-foreground" /> :
                            <Clapperboard className="w-6 h-6 text-muted-foreground" />
                          )}
                          <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <Play className="w-6 h-6 text-white fill-current ml-1" />
                          </div>
                        </div>
                        
                        <div className="flex-1 min-w-0">
                          <h4 className="font-semibold text-foreground group-hover:text-primary transition-colors line-clamp-2 pr-8">{item.name}</h4>
                          <div className="text-xs text-muted-foreground mt-1 truncate">
                            {fav.channel?.groupTitle || fav.movie?.category || fav.series?.category || 'Uncategorized'}
                          </div>
                        </div>

                        <button 
                          onClick={(e) => handleRemove(e, fav.id)}
                          className="absolute top-4 right-4 p-2 rounded-full opacity-0 group-hover:opacity-100 bg-secondary/80 text-muted-foreground hover:bg-destructive hover:text-white transition-all duration-300"
                          title="Remove from favorites"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </ScrollArea>
        </Tabs>
      </div>
    </div>
  );
}
