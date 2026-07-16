import { useGetDashboard, getGetDashboardQueryKey } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Play, Plus, Tv, Film, Clapperboard, Heart, ListVideo } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export default function Home() {
  const { data: dashboard, isLoading } = useGetDashboard();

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
      {/* Hero Banner */}
      <div className="relative rounded-2xl overflow-hidden aspect-[16/9] md:aspect-[21/9] flex items-end p-4 md:p-10 bg-secondary group">
        <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/40 to-transparent z-10" />
        <div className="absolute inset-0 bg-gradient-to-r from-primary/20 to-purple-500/20 mix-blend-overlay" />
        
        <div className="relative z-20 max-w-2xl md:translate-y-4 md:group-hover:translate-y-0 transition-transform duration-500">
          <div className="flex items-center gap-2 mb-2 md:mb-4">
            <span className="px-2 py-0.5 md:px-2.5 md:py-1 rounded bg-primary text-primary-foreground text-xs font-bold uppercase tracking-wider">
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
