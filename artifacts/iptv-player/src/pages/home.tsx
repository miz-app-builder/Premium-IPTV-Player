import { useGetDashboard, useListMovies, useListSeries } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Play, Plus, Tv, Film, Clapperboard, Heart, ListVideo, Sparkles, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export default function Home() {
  const { data: dashboard, isLoading } = useGetDashboard();
  const { data: moviesData, isLoading: moviesLoading } = useListMovies({ limit: 12, offset: 0 });
  const { data: seriesData, isLoading: seriesLoading } = useListSeries({ limit: 12, offset: 0 });
  const [, navigate] = useLocation();

  if (isLoading) {
    return (
      <div className="space-y-8 animate-in fade-in duration-500">
        <div className="h-48 md:h-[400px] rounded-2xl bg-secondary/50 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => <div key={i} className="h-32 rounded-xl bg-secondary/50 animate-pulse" />)}
        </div>
      </div>
    );
  }

  if (dashboard?.accountCount === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[70vh] text-center max-w-lg mx-auto animate-in zoom-in-95 duration-700">
        <div className="w-20 h-20 bg-primary/20 rounded-full flex items-center justify-center mb-6 shadow-[0_0_30px_rgba(225,29,72,0.3)]">
          <ListVideo className="w-10 h-10 text-primary" />
        </div>
        <h1 className="text-4xl font-bold mb-4">Welcome to Vision</h1>
        <p className="text-muted-foreground text-lg mb-8 leading-relaxed">
          Your private cinema awaits. Add an M3U playlist or Xtream Codes account to start streaming live TV, movies, and series in premium quality.
        </p>
        <Link href="/playlists">
          <Button size="lg" className="h-14 px-8 text-lg font-medium shadow-[0_0_20px_rgba(225,29,72,0.4)] hover:shadow-[0_0_30px_rgba(225,29,72,0.6)] transition-all">
            <Plus className="w-5 h-5 mr-2" /> Add Your First Playlist
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-12 pb-12 animate-in fade-in duration-700">
      {/* Hero Banner — TASK-31 enhanced */}
      <style>{`
        @keyframes gradientShift {
          0%   { background-position: 0% 50%; }
          50%  { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes badgePulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(225,29,72,0.6); }
          50%       { box-shadow: 0 0 0 6px rgba(225,29,72,0); }
        }
        .hero-gradient-bg {
          background: linear-gradient(135deg, #1a0a2e, #16213e, #0f3460, #1a0a2e, #2d1b4e);
          background-size: 300% 300%;
          animation: gradientShift 8s ease infinite;
        }
        .hero-text-enter {
          animation: slideUp 0.7s cubic-bezier(0.22,1,0.36,1) both;
        }
        .featured-badge {
          animation: badgePulse 2s ease-in-out infinite;
        }
      `}</style>

      <div className="relative rounded-2xl overflow-hidden aspect-[16/9] md:aspect-[21/9] flex items-end p-4 md:p-10 hero-gradient-bg group">
        <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/40 to-transparent z-10" />
        <div className="absolute inset-0 bg-gradient-to-r from-primary/20 to-purple-500/20 mix-blend-overlay" />
        {/* Decorative animated orbs */}
        <div className="absolute top-8 right-16 w-32 h-32 rounded-full bg-primary/10 blur-3xl animate-pulse" />
        <div className="absolute top-4 right-40 w-20 h-20 rounded-full bg-purple-500/10 blur-2xl animate-pulse" style={{ animationDelay: "1s" }} />

        <div className="relative z-20 max-w-2xl hero-text-enter md:translate-y-4 md:group-hover:translate-y-0 transition-transform duration-500">
          <div className="flex items-center gap-2 mb-2 md:mb-4">
            <span className="featured-badge px-2 py-0.5 md:px-2.5 md:py-1 rounded bg-primary text-primary-foreground text-xs font-bold uppercase tracking-wider flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              Featured
            </span>
            <span className="text-muted-foreground text-xs md:text-sm font-medium">Ready to watch</span>
          </div>
          <h1 className="text-xl md:text-5xl font-bold mb-2 md:mb-4 text-white leading-tight">Your Entertainment Command Center</h1>
          <p className="hidden md:block text-gray-300 text-lg mb-8 line-clamp-2">
            Pick up where you left off or discover new live channels, movies, and series from your playlists.
          </p>
          <div className="flex gap-3 mt-3 md:mt-0 md:opacity-0 md:group-hover:opacity-100 transition-opacity duration-500 delay-100">
            <Link href="/live">
              <Button size="sm" className="md:h-12 md:px-8 md:text-base font-medium">
                <Play className="w-4 h-4 mr-1.5 fill-current" /> Browse Live TV
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Mobile search bar — shown only on mobile above stats */}
      <Link href="/search" className="md:hidden block">
        <div className="flex items-center gap-3 px-4 h-12 rounded-2xl bg-secondary/60 border border-border/50 hover:border-primary/40 hover:bg-secondary/80 transition-all duration-200 shadow-sm">
          <Search className="w-4 h-4 text-muted-foreground shrink-0" />
          <span className="text-sm text-muted-foreground flex-1">Search channels, movies, series…</span>
          <kbd className="hidden text-[10px] text-muted-foreground/50 border border-border/50 rounded px-1.5 py-0.5">⌘K</kbd>
        </div>
      </Link>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
        <StatCard icon={Tv} label="Live Channels" value={dashboard?.channelCount} href="/live" color="text-blue-500" bg="bg-blue-500/10" />
        <StatCard icon={Film} label="Movies" value={dashboard?.movieCount} href="/movies" color="text-purple-500" bg="bg-purple-500/10" />
        <StatCard icon={Clapperboard} label="Series" value={dashboard?.seriesCount} href="/series" color="text-amber-500" bg="bg-amber-500/10" />
        <StatCard icon={Heart} label="Favorites" value={dashboard?.favoriteCount} href="/favorites" color="text-primary" bg="bg-primary/10" />
      </div>

      {/* Continue Watching / Recent */}
      {dashboard?.recentMovies && dashboard.recentMovies.length > 0 && (
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold flex items-center gap-2">
              <span className="w-1.5 h-6 bg-primary rounded-full" />
              Recently Watched Movies
            </h2>
            <Link href="/movies">
              <Button variant="ghost" className="text-muted-foreground hover:text-foreground">See all</Button>
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-6">
            {dashboard.recentMovies.map(movie => (
              <Link key={movie.id} href={`/player?url=${encodeURIComponent(movie.streamUrl)}&title=${encodeURIComponent(movie.name)}&type=movie&from=/`}>
                <div className="group cursor-pointer">
                  <div className="relative aspect-[2/3] rounded-xl overflow-hidden mb-3 bg-secondary">
                    {movie.posterUrl ? (
                      <img src={movie.posterUrl} alt={movie.name} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-secondary">
                        <Film className="w-10 h-10 text-muted-foreground/30" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                      <div className="w-14 h-14 rounded-full bg-primary flex items-center justify-center shadow-lg transform scale-50 group-hover:scale-100 transition-transform duration-300 delay-75">
                        <Play className="w-6 h-6 text-white fill-current ml-1" />
                      </div>
                    </div>
                    {movie.progressSeconds && movie.durationSeconds ? (
                      <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
                        <div className="h-full bg-primary" style={{ width: `${(movie.progressSeconds / movie.durationSeconds) * 100}%` }} />
                      </div>
                    ) : null}
                  </div>
                  <h3 className="font-medium text-sm line-clamp-1 group-hover:text-primary transition-colors">{movie.name}</h3>
                  {movie.category && <p className="text-xs text-muted-foreground">{movie.category}</p>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Recent Channels */}
      {dashboard?.recentChannels && dashboard.recentChannels.length > 0 && (
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold flex items-center gap-2">
              <span className="w-1.5 h-6 bg-blue-500 rounded-full" />
              Recent Channels
            </h2>
            <Link href="/live">
              <Button variant="ghost" className="text-muted-foreground hover:text-foreground">See all</Button>
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {dashboard.recentChannels.map(channel => (
              <Link key={channel.id} href={`/player?url=${encodeURIComponent(channel.streamUrl)}&title=${encodeURIComponent(channel.name)}&type=channel`}>
                <div className="group p-4 rounded-xl bg-card border border-border/50 hover:border-primary/50 hover:bg-secondary/50 transition-all duration-300 cursor-pointer flex items-center gap-4">
                  <div className="w-16 h-16 rounded-lg bg-secondary flex items-center justify-center shrink-0 overflow-hidden">
                    {channel.logoUrl ? (
                      <img src={channel.logoUrl} alt={channel.name} className="w-full h-full object-contain p-2" loading="lazy" />
                    ) : (
                      <Tv className="w-6 h-6 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-foreground group-hover:text-primary transition-colors truncate">{channel.name}</h3>
                    {channel.groupTitle && <p className="text-xs text-muted-foreground truncate">{channel.groupTitle}</p>}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* TASK-08: Recently Added Movies */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <span className="w-1.5 h-6 bg-purple-500 rounded-full" />
            Recently Added Movies
          </h2>
          <Link href="/movies">
            <Button variant="ghost" className="text-muted-foreground hover:text-foreground">See all</Button>
          </Link>
        </div>
        <div
          style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 8 }}
          className="[&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
        >
          {moviesLoading
            ? Array.from({ length: 8 }).map((_, i) => (
                <div key={i} style={{ minWidth: 120, flexShrink: 0 }}>
                  <Skeleton className="w-[120px] aspect-[2/3] rounded-lg mb-2" />
                  <Skeleton className="h-3 w-20 rounded" />
                </div>
              ))
            : (moviesData?.items ?? []).map(movie => (
                <div
                  key={movie.id}
                  style={{ minWidth: 120, flexShrink: 0 }}
                  className="cursor-pointer group"
                  onClick={() => {
                    if (movie.streamUrl) {
                      navigate(`/player?url=${encodeURIComponent(movie.streamUrl)}&title=${encodeURIComponent(movie.name)}&type=movie&id=${movie.id}&resume=${(movie as any).progressSeconds ?? 0}&dur=${(movie as any).durationSeconds ?? 0}&from=/`);
                    } else {
                      navigate("/movies");
                    }
                  }}
                >
                  <div className="relative w-[120px] aspect-[2/3] rounded-lg overflow-hidden bg-secondary mb-2">
                    {movie.posterUrl ? (
                      <img
                        src={movie.posterUrl}
                        alt={movie.name}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Film className="w-8 h-8 text-muted-foreground/30" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center">
                      <Play className="w-8 h-8 text-white fill-current" />
                    </div>
                  </div>
                  <p className="text-xs truncate w-[120px] text-foreground/80 group-hover:text-primary transition-colors">{movie.name}</p>
                </div>
              ))}
        </div>
      </section>

      {/* TASK-08: New Series */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <span className="w-1.5 h-6 bg-amber-500 rounded-full" />
            New Series
          </h2>
          <Link href="/series">
            <Button variant="ghost" className="text-muted-foreground hover:text-foreground">See all</Button>
          </Link>
        </div>
        <div
          style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 8 }}
          className="[&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
        >
          {seriesLoading
            ? Array.from({ length: 8 }).map((_, i) => (
                <div key={i} style={{ minWidth: 120, flexShrink: 0 }}>
                  <Skeleton className="w-[120px] aspect-[2/3] rounded-lg mb-2" />
                  <Skeleton className="h-3 w-20 rounded" />
                </div>
              ))
            : (seriesData?.items ?? []).map(series => (
                <Link key={series.id} href="/series">
                  <div style={{ minWidth: 120, flexShrink: 0 }} className="cursor-pointer group">
                    <div className="relative w-[120px] aspect-[2/3] rounded-lg overflow-hidden bg-secondary mb-2">
                      {series.posterUrl ? (
                        <img
                          src={series.posterUrl}
                          alt={series.name}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Clapperboard className="w-8 h-8 text-muted-foreground/30" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center">
                        <Play className="w-8 h-8 text-white fill-current" />
                      </div>
                    </div>
                    <p className="text-xs truncate w-[120px] text-foreground/80 group-hover:text-primary transition-colors">{series.name}</p>
                  </div>
                </Link>
              ))}
        </div>
      </section>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, href, color, bg }: any) {
  return (
    <Link href={href}>
      <div className="p-6 rounded-xl bg-card border border-border/50 hover:border-border hover:bg-secondary/50 transition-all cursor-pointer group">
        <div className={`w-12 h-12 rounded-lg ${bg} ${color} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300`}>
          <Icon className="w-6 h-6" />
        </div>
        <div className="text-3xl font-bold mb-1">{value?.toLocaleString() || 0}</div>
        <div className="text-sm text-muted-foreground font-medium">{label}</div>
      </div>
    </Link>
  );
}
