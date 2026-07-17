import { useState } from "react";
import { useLocation } from "wouter";
import {
  useListProgress,
  useDeleteProgress,
  getListProgressQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Clock, Film, Clapperboard, Play, Trash2, Tv } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";

export default function HistoryPage() {
  const [activeTab, setActiveTab] = useState<"movie" | "episode">("movie");
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: allProgress, isLoading } = useListProgress();

  const deleteProgress = useDeleteProgress({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListProgressQueryKey() });
      },
    },
  });

  const movies = allProgress?.filter((p) => p.itemType === "movie") ?? [];
  const episodes = allProgress?.filter((p) => p.itemType === "episode") ?? [];

  const handleDelete = (e: React.MouseEvent, itemType: "channel" | "movie" | "episode", itemId: number) => {
    e.stopPropagation();
    deleteProgress.mutate(
      { itemType, itemId },
      {
        onSuccess: () => {
          toast({ title: "Removed from watch history" });
        },
      }
    );
  };

  const handleClearAll = () => {
    const items = allProgress ?? [];
    if (!items.length) return;
    Promise.all(
      items.map((p) =>
        deleteProgress.mutateAsync({ itemType: p.itemType as "channel" | "movie" | "episode", itemId: p.itemId })
      )
    ).then(() => {
      queryClient.invalidateQueries({ queryKey: getListProgressQueryKey() });
      toast({ title: "Watch history cleared" });
    });
  };

  const getProgressPercent = (positionSeconds: number, durationSeconds?: number | null) => {
    if (!durationSeconds || durationSeconds <= 0) return 0;
    return Math.min(100, Math.round((positionSeconds / durationSeconds) * 100));
  };

  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
  };

  const handleResume = (p: NonNullable<typeof allProgress>[number]) => {
    if (p.itemType === "movie" && p.movie) {
      navigate(
        `/player?url=${encodeURIComponent(p.movie.streamUrl)}&title=${encodeURIComponent(p.movie.name)}&type=movie&id=${p.itemId}`
      );
    } else if (p.itemType === "episode" && p.episode) {
      const title = p.episode.name ?? `Episode ${p.episode.episodeNum}`;
      navigate(
        `/player?url=${encodeURIComponent(p.episode.streamUrl)}&title=${encodeURIComponent(title)}&type=episode&id=${p.itemId}`
      );
    }
  };

  const renderSkeletons = () => (
    <div className="flex flex-col gap-3">
      {[...Array(5)].map((_, i) => (
        <div key={i} className="h-24 bg-card border border-border/50 rounded-xl animate-pulse" />
      ))}
    </div>
  );

  const renderEmpty = () => (
    <div className="flex flex-col items-center justify-center py-20 text-center bg-card/30 rounded-2xl border border-dashed border-border/50">
      <Clock className="w-16 h-16 text-muted-foreground/30 mb-4" />
      <h3 className="text-2xl font-bold text-foreground mb-2">No watch history yet</h3>
      <p className="text-muted-foreground max-w-md">
        Start watching something and it will appear here.
      </p>
    </div>
  );

  const renderItems = (items: NonNullable<typeof allProgress>) => {
    if (isLoading) return renderSkeletons();
    if (!items.length) return renderEmpty();

    return (
      <div className="flex flex-col gap-3">
        {items.map((p) => {
          const isMovie = p.itemType === "movie";
          const isEpisode = p.itemType === "episode";
          const title = isMovie
            ? p.movie?.name ?? "Unknown"
            : isEpisode
            ? p.episode?.name ?? `Episode ${p.episode?.episodeNum ?? ""}`
            : "Unknown";
          const subtitle = isMovie
            ? (p.movie as any)?.category ?? "Movie"
            : isEpisode
            ? `Episode ${p.episode?.episodeNum ?? ""}`
            : "";
          const percent = getProgressPercent(p.positionSeconds, p.durationSeconds);
          const canResume = (isMovie && !!p.movie?.streamUrl) || (isEpisode && !!p.episode?.streamUrl);

          return (
            <div
              key={p.id}
              className="group relative bg-card border border-border/50 hover:border-primary/30 hover:bg-secondary/20 rounded-xl p-4 transition-all duration-300 flex items-center gap-4"
            >
              {/* Thumbnail */}
              <div className="w-16 h-20 rounded-lg bg-secondary flex items-center justify-center shrink-0 overflow-hidden shadow-inner">
                {isMovie ? (
                  <Film className="w-7 h-7 text-muted-foreground" />
                ) : isEpisode ? (
                  <Clapperboard className="w-7 h-7 text-muted-foreground" />
                ) : (
                  <Tv className="w-7 h-7 text-muted-foreground" />
                )}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wide ${
                      isMovie
                        ? "bg-blue-500/20 text-blue-400"
                        : "bg-purple-500/20 text-purple-400"
                    }`}
                  >
                    {isMovie ? "Movie" : "Episode"}
                  </span>
                </div>
                <h4 className="font-semibold text-foreground line-clamp-1 pr-2">{title}</h4>
                <p className="text-xs text-muted-foreground truncate mb-2">{subtitle}</p>
                {/* Progress bar */}
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-1.5 bg-secondary rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-muted-foreground shrink-0">
                    {percent}%
                    {p.durationSeconds ? ` · ${formatDuration(p.durationSeconds)}` : ""}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col gap-2 shrink-0">
                {canResume && (
                  <Button
                    size="sm"
                    className="h-8 gap-1 text-xs"
                    onClick={() => handleResume(p)}
                  >
                    <Play className="w-3 h-3 fill-current" />
                    Resume
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 gap-1 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                  onClick={(e) => handleDelete(e, p.itemType as "channel" | "movie" | "episode", p.itemId)}
                >
                  <Trash2 className="w-3 h-3" />
                  Delete
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex flex-col animate-in fade-in duration-500">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
            <Clock className="w-8 h-8 text-primary" />
            Watch History
          </h1>
          <p className="text-muted-foreground mt-2">Pick up where you left off.</p>
        </div>
        {(allProgress?.length ?? 0) > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 text-muted-foreground hover:text-destructive hover:border-destructive"
            onClick={handleClearAll}
          >
            <Trash2 className="w-4 h-4 mr-1" />
            Clear All
          </Button>
        )}
      </div>

      <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="flex flex-col">
        <TabsList className="bg-secondary/50 p-1 w-full max-w-sm mb-6 grid grid-cols-2">
          <TabsTrigger value="movie" className="flex items-center gap-2">
            <Film className="w-4 h-4" /> Movies
          </TabsTrigger>
          <TabsTrigger value="episode" className="flex items-center gap-2">
            <Clapperboard className="w-4 h-4" /> Episodes
          </TabsTrigger>
        </TabsList>

        <TabsContent value="movie">
          <ScrollArea className="pr-4 -mr-4 pb-8">{renderItems(movies)}</ScrollArea>
        </TabsContent>
        <TabsContent value="episode">
          <ScrollArea className="pr-4 -mr-4 pb-8">{renderItems(episodes)}</ScrollArea>
        </TabsContent>
      </Tabs>
    </div>
  );
}
