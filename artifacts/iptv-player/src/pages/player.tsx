import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useLocation } from "wouter";
import Hls from "hls.js";
import {
  ArrowLeft, Play, Pause, Volume2, VolumeX,
  Maximize, Minimize, Loader2, SkipBack, SkipForward,
  PictureInPicture2, Lock, Unlock, RotateCcw,
  Heart, Search, X, LayoutGrid, List, ChevronDown, Settings, Radio, Minimize2,
  Sparkles, Gauge, Zap, Monitor, Music2, Captions, Moon,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { listChannels, useListChannelCategories, useUpdateProgress, useGetChannel, getGetChannelQueryKey, getListChannelCategoriesQueryKey, useAddFavorite, useRemoveFavorite, useListSeries, useListMovies, useListMovieCategories, getListMovieCategoriesQueryKey, useListSeriesCategories, getListSeriesQueryKey, getListSeriesCategoriesQueryKey, getListMoviesQueryKey } from "@workspace/api-client-react";
import { useSkipDuration } from "@/hooks/use-skip-duration";
import { useLockGate } from "@/hooks/use-lock-gate";
import { useToast } from "@/hooks/use-toast";
import { useMiniPlayer } from "@/contexts/mini-player-context";
import { detectUrlType, extractYouTubeId } from "@/lib/url-type";

// ── Types ─────────────────────────────────────────────────────────────────────
interface PlaylistItem {
  id: number;
  name: string;
  streamUrl: string;
  type: string;
  accountId?: number;
}
interface Playlist {
  items: PlaylistItem[];
  currentIndex: number;
}

function readPlaylist(key: string): Playlist | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed.channels && !parsed.items) parsed.items = parsed.channels;
    if (!Array.isArray(parsed.items)) return null;
    return parsed as Playlist;
  } catch { return null; }
}

type SkipFlash = { side: "left" | "right"; count: number } | null;
type SeekHint = { delta: number } | null;

// ── EPG helpers (deterministic fake program info) ─────────────────────────────
const EPG_PROGRAMS = ["Morning Show","News Hour","Sports Live","Documentary","Drama Series","Evening Report","Prime Time","Late Night","Talk Show","Movie of the Week","Live Event","Kids Programming","Weather Update","Business News","Entertainment Tonight"];
function getEpgProgram(channelName: string, hourOffset = 0): string {
  const hour = new Date().getHours() + hourOffset;
  let hash = 0;
  for (let i = 0; i < channelName.length; i++) hash = ((hash << 5) - hash + channelName.charCodeAt(i)) | 0;
  return EPG_PROGRAMS[Math.abs(hash + hour * 31337) % EPG_PROGRAMS.length];
}
function getTimeSlot(hourOffset = 0): string {
  const h = (new Date().getHours() + hourOffset) % 24;
  return `${String(h).padStart(2,"0")}:00–${String((h+1)%24).padStart(2,"0")}:00`;
}

// ── Avatar color from name hash (module-level, never recreated) ──────────────
const _avatarColors = [
  "#e53935","#d81b60","#8e24aa","#5e35b1","#3949ab",
  "#1e88e5","#039be5","#00897b","#43a047","#fb8c00",
  "#f4511e","#6d4c41","#546e7a","#c0392b","#2980b9",
];
function nameToColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return _avatarColors[Math.abs(hash) % _avatarColors.length];
}

export default function PlayerPage() {
  const [, navigate] = useLocation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const { toast } = useToast();
  const { setMiniPlayer } = useMiniPlayer();

  const searchParams = new URLSearchParams(window.location.search);
  const initUrl    = searchParams.get("url") || "";
  const initTitle  = searchParams.get("title") || "Unknown Content";
  const type       = (searchParams.get("type") as "channel" | "movie" | "episode") || "movie";
  const itemIdStr  = searchParams.get("id");
  const itemId     = itemIdStr ? parseInt(itemIdStr) : null;
  const fromPage   = searchParams.get("from") || (type === "channel" ? "/live" : "/");
  const resumeStr  = searchParams.get("resume");
  const resumeSecs = resumeStr ? parseFloat(resumeStr) : 0;
  // Mutable ref so HLS effect always reads the latest resume target without
  // needing to be in the dependency array (avoids spurious reloads).
  const pendingResumeRef = useRef<number>(resumeSecs);
  // Real duration from movie/episode metadata (passed as URL param) — used when
  // HLS.js reports wrong duration (e.g. live-manifest VOD streams from IPTV providers)
  const knownDurStr = searchParams.get("dur");
  const knownDuration = knownDurStr ? parseFloat(knownDurStr) : 0;

  const { skipSeconds } = useSkipDuration();
  const { checkLock, LockDialog } = useLockGate();
  const queryClient = useQueryClient();

  const invalidateFavQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["player-channels-all"] });
    queryClient.invalidateQueries({ queryKey: getListSeriesQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListMoviesQueryKey() });
    queryClient.invalidateQueries({ queryKey: ["favorites"] });
  };
  const addFav = useAddFavorite({ mutation: { onSuccess: invalidateFavQueries } });
  const removeFav = useRemoveFavorite({ mutation: { onSuccess: invalidateFavQueries } });
  const toggleChannelFav = (e: React.MouseEvent, ch: any) => {
    e.stopPropagation();
    if (ch.isFavorite) removeFav.mutate({ id: ch.favoriteId } as any);
    else addFav.mutate({ data: { itemType: "channel", itemId: ch.id } });
  };
  const toggleSeriesFav = (e: React.MouseEvent, s: any) => {
    e.stopPropagation();
    if (s.isFavorite) removeFav.mutate({ id: s.favoriteId } as any);
    else addFav.mutate({ data: { itemType: "series", itemId: s.id } });
  };
  const toggleMovieFav = (e: React.MouseEvent, m: any) => {
    e.stopPropagation();
    if (m.isFavorite) removeFav.mutate({ id: m.favoriteId } as any);
    else addFav.mutate({ data: { itemType: "movie", itemId: m.id } });
  };

  const currentUrlRef = useRef(initUrl);
  const currentTitleRef = useRef(initTitle);
  const currentChannelIdRef = useRef(itemId);

  useEffect(() => {
    setMiniPlayer(null);
    return () => {
      if (currentUrlRef.current) {
        setMiniPlayer({
          url: currentUrlRef.current,
          title: currentTitleRef.current,
          type,
          id: currentChannelIdRef.current ?? undefined,
          fromPage
        });
      }
    };
  }, []);

  // Activate floating mini player and navigate away
  const activateMiniPlayer = useCallback(() => {
    if (currentUrlRef.current) {
      setMiniPlayer({
        url: currentUrlRef.current,
        title: currentTitleRef.current,
        type,
        id: currentChannelIdRef.current ?? undefined,
        fromPage,
      });
    }
    navigate(fromPage);
  }, [type, fromPage, navigate, setMiniPlayer]);

  const [currentUrl, setCurrentUrl]         = useState(initUrl);
  const [currentTitle, setCurrentTitle]     = useState(initTitle);
  const [currentChannelId, setCurrentChannelId] = useState<number | null>(itemId);

  // Derived URL type — selects renderer: YouTube iframe, HLS/native video, FTP info, web URL
  // forcePlayAsStream lets the user override "web" detection and attempt HLS/direct playback
  const [forcePlayAsStream, setForcePlayAsStream] = useState(false);
  // showIframeEmbed: show the web URL inside a fullscreen iframe within the player
  const [showIframeEmbed, setShowIframeEmbed] = useState(false);
  // hlsFallbackToWeb: set when HLS fails on a non-.m3u8 URL → fall back to web overlay instead of error
  const [hlsFallbackToWeb, setHlsFallbackToWeb] = useState(false);
  const detectedUrlType = detectUrlType(currentUrl);
  const urlType = hlsFallbackToWeb
    ? "web"
    : (forcePlayAsStream && detectedUrlType === "web") ? "hls"
    : detectedUrlType;
  // Reset overrides when URL changes
  useEffect(() => { setForcePlayAsStream(false); setHlsFallbackToWeb(false); setShowIframeEmbed(false); }, [currentUrl]);
  const youtubeId = urlType === "youtube" ? extractYouTubeId(currentUrl) : null;

  // ── Playlist ──────────────────────────────────────────────────────────────
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  useEffect(() => {
    const key = type === "channel" ? "channelPlaylist" : "vodPlaylist";
    setPlaylist(readPlaylist(key));
  }, [type]);

  useEffect(() => {
    currentUrlRef.current = currentUrl;
    currentTitleRef.current = currentTitle;
    currentChannelIdRef.current = currentChannelId;
  }, [currentUrl, currentTitle, currentChannelId]);

  const prevItem = playlist && playlist.currentIndex > 0
    ? playlist.items[playlist.currentIndex - 1] : null;
  const nextItem = playlist && playlist.currentIndex < playlist.items.length - 1
    ? playlist.items[playlist.currentIndex + 1] : null;

  const goToItem = useCallback((item: PlaylistItem, newIndex: number) => {
    if (!playlist) return;
    checkLock(item.accountId, () => {
      const updated = { items: playlist.items, currentIndex: newIndex };
      setPlaylist(updated);
      const key = type === "channel" ? "channelPlaylist" : "vodPlaylist";
      sessionStorage.setItem(key, JSON.stringify(updated));
      setCurrentUrl(item.streamUrl);
      setCurrentTitle(item.name);
      if (item.id) setCurrentChannelId(item.id);
    });
  }, [playlist, type, checkLock]);

  // ── Player state ──────────────────────────────────────────────────────────
  const [isPlaying, setIsPlaying]         = useState(true);
  const [volume, setVolume]               = useState(1);
  const [isMuted, setIsMuted]             = useState(false);
  const [showVolumeSlider, setShowVolumeSlider] = useState(false);
  const volumeSliderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [progress, setProgress]           = useState(0);
  const [duration, setDuration]           = useState(0);
  const [isFullscreen, setIsFullscreen]   = useState(false);
  const [showControls, setShowControls]   = useState(true);
  const [isBuffering, setIsBuffering]     = useState(true);
  const [error, setError]                 = useState<string | null>(null);
  const [isPiP, setIsPiP]                 = useState(false);
  const [isLocked, setIsLocked]           = useState(false);
  const [isAmbientMode, setIsAmbientMode] = useState(false);
  const [skipFlash, setSkipFlash]         = useState<SkipFlash>(null);
  const [seekHint, setSeekHint]           = useState<SeekHint>(null);

  // ── Settings sheet state ──────────────────────────────────────────────────
  const [settingsOpen, setSettingsOpen]   = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [sleepTimer, setSleepTimer]       = useState<number | null>(null); // minutes, null = off
  const [sleepRemaining, setSleepRemaining] = useState<number | null>(null); // seconds
  const [aspectRatio, setAspectRatio]     = useState<"default" | "4:3" | "stretch" | "fit">("default");
  const [selectedQuality, setSelectedQuality] = useState<number>(-1); // -1 = auto
  const [selectedAudio, setSelectedAudio] = useState<number>(-1);
  const [selectedSubtitle, setSelectedSubtitle] = useState<number>(-1); // -1 = off
  const [hlsAudioTracks, setHlsAudioTracks] = useState<Array<{ id: number; name: string }>>([]);
  const [hlsLevels, setHlsLevels]         = useState<Array<{ height: number; index: number }>>([]);
  const [hlsSubtitleTracks, setHlsSubtitleTracks] = useState<Array<{ id: number; name: string }>>([]);
  const sleepTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Subtitle appearance (synced with /settings localStorage) ─────────────
  const [subtitleFontSize, setSubtitleFontSize] = useState(() => localStorage.getItem("subtitleFontSize") || "18px");
  const [subtitleColor, setSubtitleColor]       = useState(() => localStorage.getItem("subtitleColor") || "white");
  const [subtitleBackground, setSubtitleBg]     = useState(() => localStorage.getItem("subtitleBackground") || "none");

  // ── Channel list filter state ─────────────────────────────────────────────
  const [chCategory,     setChCategory]     = useState<string | undefined>(undefined);
  const [chCatOpen,      setChCatOpen]      = useState(false);
  const [chSearch,       setChSearch]       = useState("");
  const [chDebSearch,    setChDebSearch]    = useState("");
  const [chFavOnly,      setChFavOnly]      = useState(false);
  const [chSearchOpen,   setChSearchOpen]   = useState(false);
  const [chView,         setChView]         = useState<"list" | "grid">("list");
  const chCatRef = useRef<HTMLDivElement>(null);

  // Close channel category dropdown on outside tap
  useEffect(() => {
    if (!chCatOpen) return;
    const handler = (e: MouseEvent | TouchEvent) => {
      if (chCatRef.current && !chCatRef.current.contains(e.target as Node)) setChCatOpen(false);
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("touchstart", handler);
    return () => { document.removeEventListener("mousedown", handler); document.removeEventListener("touchstart", handler); };
  }, [chCatOpen]);

  // ── Series panel filter state ─────────────────────────────────────────────
  const [srCategory,   setSrCategory]   = useState<string | undefined>(undefined);
  const [srCatOpen,    setSrCatOpen]    = useState(false);
  const [srSearch,     setSrSearch]     = useState("");
  const [srSearchOpen, setSrSearchOpen] = useState(false);
  const [srView,       setSrView]       = useState<"list" | "grid">("list");
  const [srFavOnly,    setSrFavOnly]    = useState(false);
  const srCatRef = useRef<HTMLDivElement>(null);

  // Close series category dropdown on outside tap
  useEffect(() => {
    if (!srCatOpen) return;
    const handler = (e: MouseEvent | TouchEvent) => {
      if (srCatRef.current && !srCatRef.current.contains(e.target as Node)) setSrCatOpen(false);
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("touchstart", handler);
    return () => { document.removeEventListener("mousedown", handler); document.removeEventListener("touchstart", handler); };
  }, [srCatOpen]);

  // ── Movies panel filter state ─────────────────────────────────────────────
  const [mvCategory,   setMvCategory]   = useState<string | undefined>(undefined);
  const [mvCatOpen,    setMvCatOpen]    = useState(false);
  const [mvSearch,     setMvSearch]     = useState("");
  const [mvDebSearch,  setMvDebSearch]  = useState("");
  const [mvSearchOpen, setMvSearchOpen] = useState(false);
  const [mvView,       setMvView]       = useState<"list" | "grid">("list");
  const [mvFavOnly,    setMvFavOnly]    = useState(false);
  const mvCatRef = useRef<HTMLDivElement>(null);

  // Close category dropdown on outside tap
  useEffect(() => {
    if (!mvCatOpen) return;
    const handler = (e: MouseEvent | TouchEvent) => {
      if (mvCatRef.current && !mvCatRef.current.contains(e.target as Node)) {
        setMvCatOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("touchstart", handler);
    return () => { document.removeEventListener("mousedown", handler); document.removeEventListener("touchstart", handler); };
  }, [mvCatOpen]);

  // Debounce channel search
  useEffect(() => {
    const t = setTimeout(() => setChDebSearch(chSearch), 300);
    return () => clearTimeout(t);
  }, [chSearch]);

  // Debounce movie search
  useEffect(() => {
    const t = setTimeout(() => setMvDebSearch(mvSearch), 300);
    return () => clearTimeout(t);
  }, [mvSearch]);

  // ── Mobile/orientation state ──────────────────────────────────────────────
  const [isMobile, setIsMobile]               = useState(() => window.innerWidth < 640);
  const [isPortrait, setIsPortrait]           = useState(() => window.innerHeight > window.innerWidth);
  const [isAutoplayBlocked, setIsAutoplayBlocked] = useState(false);
  const [showRetry, setShowRetry]             = useState(false);
  const [showLandscapeHint, setShowLandscapeHint] = useState(false);

  const controlsTimeoutRef    = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipFlashTimerRef     = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seekHintTimerRef      = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bufferingTimeoutRef   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPlayingRef          = useRef(isPlaying);
  const ambientCanvasRef      = useRef<HTMLCanvasElement>(null);
  const ambientAnimRef        = useRef<number | null>(null);
  const landscapeHintShownRef = useRef(false);
  const lastSavedProgressRef  = useRef(0);
  const lastTapRef = useRef<{ time: number; side: "left" | "right" } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const channelListRef = useRef<HTMLDivElement>(null);
  const chSentinelRef  = useRef<HTMLDivElement>(null);
  const movieListRef   = useRef<HTMLDivElement>(null);
  const seriesListRef  = useRef<HTMLDivElement>(null);

  const updateProgressMutation = useUpdateProgress();

  // Fetch current channel data so "Now Playing" pin always works
  // even if the channel is beyond the first loaded page
  const { data: currentChannelData } = useGetChannel(currentChannelId ?? 0, {
    query: { enabled: type === "channel" && !!currentChannelId, queryKey: getGetChannelQueryKey(currentChannelId ?? 0) },
  });

  // ── Orientation / resize ──────────────────────────────────────────────────
  useEffect(() => {
    const update = () => {
      setIsMobile(window.innerWidth < 640);
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  // ── Categories for filter dropdown ───────────────────────────────────────
  const { data: chCategories } = useListChannelCategories(undefined, { query: { enabled: type === "channel", queryKey: getListChannelCategoriesQueryKey() } });
  const { data: mvCategories } = useListMovieCategories(undefined, { query: { enabled: type === "movie" && fromPage !== "/series", queryKey: getListMovieCategoriesQueryKey() } });

  // ── Series / Movies list for VOD bottom panel ─────────────────────────────
  const isSeriesPanel = type === "episode" || (type === "movie" && fromPage === "/series");
  const { data: seriesListData } = useListSeries(undefined, { query: { enabled: isSeriesPanel, queryKey: getListSeriesQueryKey() } });
  const { data: srCategories }   = useListSeriesCategories(undefined, { query: { enabled: isSeriesPanel, queryKey: getListSeriesCategoriesQueryKey() } });
  const { data: moviesListData } = useListMovies(undefined, { query: { enabled: type === "movie" && fromPage !== "/series", queryKey: getListMoviesQueryKey() } });
  const rawSeriesList: any[] = (seriesListData as any)?.items ?? [];
  const allMoviesList: any[] = (moviesListData as any)?.items ?? [];

  // Apply movie category / favorites / search filter client-side
  const filteredMoviesList = allMoviesList.filter((m: any) => {
    if (mvFavOnly && !m.isFavorite) return false;
    if (mvCategory && m.category !== mvCategory) return false;
    if (mvDebSearch && !m.name.toLowerCase().includes(mvDebSearch.toLowerCase())) return false;
    return true;
  });

  // Apply series category / favorites / search filter client-side
  const allSeriesList = rawSeriesList.filter((s: any) => {
    if (srFavOnly && !s.isFavorite) return false;
    if (srCategory && s.category !== srCategory) return false;
    if (srSearch && !s.name.toLowerCase().includes(srSearch.toLowerCase())) return false;
    return true;
  });

  // ── Series playlist auto-build (direct series play, type=movie, from=/series) ─
  // Mirrors the channel playlist approach: once rawSeriesList loads, build a
  // full playlist so Prev/Next can navigate between series just like channels.
  useEffect(() => {
    if (!isSeriesPanel || type !== "movie" || rawSeriesList.length === 0) return;
    const items = rawSeriesList
      .filter((s: any) => s.streamUrl)
      .map((s: any) => ({
        id: s.id,
        name: s.name,
        streamUrl: s.streamUrl,
        type: "movie" as const,
        accountId: s.accountId,
      }));
    if (items.length === 0) return;
    const currentIdx = items.findIndex((it: any) => it.id === itemId);
    if (currentIdx < 0) return;
    const pl = { items, currentIndex: currentIdx };
    setPlaylist(pl);
    sessionStorage.setItem("vodPlaylist", JSON.stringify(pl));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawSeriesList, isSeriesPanel, type]);

  // ── All-channels query (portrait list — filterable, full 12k+) ────────────
  const {
    data: chInfinite,
    fetchNextPage: chFetchNext,
    hasNextPage: chHasNext,
    isFetchingNextPage: chFetching,
  } = useInfiniteQuery({
    queryKey: ["player-channels-all", chCategory, chDebSearch, chFavOnly],
    queryFn: ({ pageParam = 0 }) =>
      listChannels({
        category: chCategory,
        search: chDebSearch || undefined,
        favoritesOnly: chFavOnly || undefined,
        limit: 200,
        offset: pageParam as number,
      }),
    initialPageParam: 0,
    getNextPageParam: (last: any, pages) => {
      const loaded = pages.flatMap((p: any) => p.items).length;
      return loaded < (last.total ?? 0) ? loaded : undefined;
    },
    enabled: type === "channel",
    staleTime: 5 * 60 * 1000,
  });

  const allChannels = useMemo(
    () => chInfinite?.pages.flatMap((p: any) => p.items) ?? [],
    [chInfinite],
  );
  const chTotal: number = (chInfinite?.pages[0] as any)?.total ?? 0;

  // Index of currently playing channel in the full (unfiltered) list
  const chCurrentIndex = useMemo(
    () => allChannels.findIndex((c: any) => c.streamUrl === currentUrl),
    [allChannels, currentUrl],
  );

  // ── Sentinel observer — load more channels in the list ────────────────────
  useEffect(() => {
    const sentinel = chSentinelRef.current;
    if (!sentinel) return;
    const obs = new IntersectionObserver(
      (entries) => { if (entries[0].isIntersecting && chHasNext && !chFetching) chFetchNext(); },
      { threshold: 0.1 },
    );
    obs.observe(sentinel);
    return () => obs.disconnect();
  }, [chHasNext, chFetching, chFetchNext]);

  // Switch to a channel that may NOT be in the sessionStorage playlist
  const switchChannel = useCallback((ch: { id: number; name: string; streamUrl: string; accountId?: number }) => {
    checkLock(ch.accountId, () => {
      setCurrentUrl(ch.streamUrl);
      setCurrentTitle(ch.name);
      setCurrentChannelId(ch.id);
      // Update playlist so prev/next still works with loaded channels
      const items = allChannels.map((c: any) => ({
        id: c.id, name: c.name, streamUrl: c.streamUrl,
        type: "channel", accountId: c.accountId,
      }));
      const idx = items.findIndex((c: any) => c.id === ch.id);
      const updated = { items, currentIndex: idx >= 0 ? idx : 0 };
      setPlaylist(updated);
      sessionStorage.setItem("channelPlaylist", JSON.stringify(updated));
    });
  }, [checkLock, allChannels]);

  // ── Auto-scroll channel list — bring current item to top of container ───
  useEffect(() => {
    if (!channelListRef.current || allChannels.length === 0) return;
    const t = setTimeout(() => {
      const container = channelListRef.current;
      const el = container?.querySelector("[data-ch-current='true']") as HTMLElement | null;
      if (el && container) {
        // Scroll so the current channel sits at the very top of the list container
        container.scrollTop = el.offsetTop - container.offsetTop;
      }
    }, 120);
    return () => clearTimeout(t);
  }, [currentUrl, allChannels.length]);

  // ── Auto-scroll movie list — bring current item to top of container ────
  useEffect(() => {
    if (!movieListRef.current || allMoviesList.length === 0) return;
    const t = setTimeout(() => {
      const container = movieListRef.current;
      const el = container?.querySelector("[data-mv-current='true']") as HTMLElement | null;
      if (el && container) {
        container.scrollTop = el.offsetTop - container.offsetTop;
      }
    }, 120);
    return () => clearTimeout(t);
  }, [currentChannelId, allMoviesList.length]);

  // ── Auto-scroll series list — bring current item to top of container ───
  useEffect(() => {
    if (!seriesListRef.current || allSeriesList.length === 0) return;
    const t = setTimeout(() => {
      const container = seriesListRef.current;
      const el = container?.querySelector("[data-sr-current='true']") as HTMLElement | null;
      if (el && container) {
        container.scrollTop = el.offsetTop - container.offsetTop;
      }
    }, 120);
    return () => clearTimeout(t);
  }, [currentTitle, currentChannelId, allSeriesList.length]);

  // ── Landscape hint (once, 2s after first play) ────────────────────────────
  useEffect(() => {
    if (!isMobile || !isPortrait || !isPlaying || isFullscreen || landscapeHintShownRef.current) return;
    landscapeHintShownRef.current = true;
    const t = setTimeout(() => {
      setShowLandscapeHint(true);
      setTimeout(() => setShowLandscapeHint(false), 4000);
    }, 2000);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying]);

  // ── Retry ─────────────────────────────────────────────────────────────────
  const retryPlayback = useCallback(() => {
    setShowRetry(false); setError(null); setIsBuffering(true); setIsAutoplayBlocked(false);
    const url = currentUrl;
    setCurrentUrl(""); setTimeout(() => setCurrentUrl(url), 50);
  }, [currentUrl]);

  // ── HLS / native ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!currentUrl) return;
    // YouTube, FTP, and web URLs don't use the <video> element — skip HLS setup
    const uType = detectUrlType(currentUrl);
    if (uType === "youtube" || uType === "ftp" || uType === "web" || uType === "unknown") {
      setIsBuffering(false);
      setError(null);
      return;
    }
    if (!videoRef.current) return;
    const video = videoRef.current;
    let hls: Hls | null = null;
    setIsBuffering(true); setError(null); setProgress(0); setDuration(0);
    setShowRetry(false); setIsAutoplayBlocked(false);
    // Reset HLS-dependent settings
    setHlsAudioTracks([]); setHlsLevels([]); setHlsSubtitleTracks([]);
    setSelectedQuality(-1); setSelectedAudio(-1); setSelectedSubtitle(-1);

    const tryPlay = () => {
      video.play().catch((err: Error) => {
        if (err.name === "NotAllowedError") { setIsAutoplayBlocked(true); setIsBuffering(false); }
      });
    };

    if (Hls.isSupported() && (currentUrl.includes(".m3u8") || currentUrl.includes("/hls/"))) {
      const isVod = type !== "channel";

      // ── VOD Manifest Patcher ─────────────────────────────────────────────────
      // Many IPTV providers serve movie/episode streams as live-type HLS manifests
      // (no EXT-X-ENDLIST tag). HLS.js then treats them as live, seeks to live edge,
      // and reports only the rolling buffer window as duration (e.g. 81 seconds).
      // Fix: wrap the default HLS.js loader to intercept playlist responses,
      // detect live-type manifests, and inject EXT-X-ENDLIST so HLS.js treats
      // the stream as proper VOD with full seeking and correct duration.
      const makeVodPatchingLoader = () => {
        // Hls.DefaultConfig.loader is the built-in XhrLoader — always defined.
        // We wrap it rather than extending Hls.DefaultConfig.pLoader (which is
        // undefined by default and causes a runtime crash).
        const DefaultLoader = Hls.DefaultConfig.loader as any;
        return class VodPatchingLoader {
          private inner: any;
          constructor(config: any) { this.inner = new DefaultLoader(config); }
          get stats()   { return this.inner.stats; }
          get context() { return this.inner.context; }
          destroy() { this.inner.destroy(); }
          abort()   { this.inner.abort(); }
          load(context: any, hlsCfg: any, callbacks: any) {
            if (context.type === "manifest" || context.type === "level") {
              const origSuccess = callbacks.onSuccess;
              callbacks.onSuccess = (response: any, stats: any, ctx: any, net: any) => {
                const text: string = typeof response.data === "string" ? response.data : "";
                if (
                  text &&
                  !text.includes("#EXT-X-ENDLIST") &&
                  !text.includes("PLAYLIST-TYPE:VOD") &&
                  !text.includes("PLAYLIST-TYPE:EVENT")
                ) {
                  // Sum all EXTINF durations to compute the real total duration
                  const extinfs = Array.from(text.matchAll(/#EXTINF:([\d.]+)/g)) as RegExpMatchArray[];
                  if (extinfs.length > 2) {
                    const totalSecs = extinfs.reduce((s: number, m: RegExpMatchArray) => s + parseFloat(m[1] as string), 0);
                    if (totalSecs > 60) {
                      // Patch: append EXT-X-ENDLIST so HLS.js treats this as a finite VOD
                      response.data = text.trimEnd() + "\n#EXT-X-ENDLIST\n";
                      // Update player duration immediately from manifest fragment sum
                      setDuration(totalSecs);
                    }
                  }
                }
                origSuccess(response, stats, ctx, net);
              };
            }
            this.inner.load(context, hlsCfg, callbacks);
          }
        };
      };

      hls = new Hls(isVod ? {
        // VOD config — force start from position 0, never seek to live edge
        pLoader: makeVodPatchingLoader() as any,  // ← patches live-manifest VOD to real VOD
        enableWorker: true,
        lowLatencyMode: false,
        startPosition: 0,          // ← prevents HLS.js seeking to live edge on live-type manifests
        backBufferLength: 60,
        maxBufferLength: 30,
        maxMaxBufferLength: 120,
        maxBufferSize: 40 * 1000 * 1000,
        fragLoadingMaxRetry: 4, manifestLoadingMaxRetry: 3, levelLoadingMaxRetry: 3,
      } : {
        // Live config — low latency for channel streams
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
        maxBufferLength: 20,
        maxMaxBufferLength: 40,
        maxBufferSize: 20 * 1000 * 1000,
        fragLoadingMaxRetry: 4, manifestLoadingMaxRetry: 3, levelLoadingMaxRetry: 3,
      });
      hls.loadSource(currentUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        // For VOD: always explicitly set currentTime — either resume position or 0.
        // This overrides any live-edge seek HLS.js may have applied for live-manifest VOD streams.
        if (isVod) {
          video.currentTime = pendingResumeRef.current > 5 ? pendingResumeRef.current : 0;
        }
        tryPlay();
        // Populate quality levels
        setHlsLevels(hls!.levels.map((lvl, i) => ({ height: lvl.height, index: i })));
        // Populate audio tracks
        if (hls!.audioTracks.length > 1) {
          setHlsAudioTracks(hls!.audioTracks.map((t) => ({ id: t.id, name: t.name || `Track ${t.id}` })));
          setSelectedAudio(hls!.audioTrack);
        }
        // Populate subtitle tracks
        if (hls!.subtitleTracks.length > 0) {
          setHlsSubtitleTracks(hls!.subtitleTracks.map((t) => ({ id: t.id, name: t.name || `Sub ${t.id}` })));
          setSelectedSubtitle(-1);
        }
      });
      // ── LEVEL_LOADED: update duration as HLS.js discovers segments ───────────
      // For manifests where patcher already injected EXT-X-ENDLIST, HLS.js will
      // now compute totalduration from all segments. Also catches multi-level manifests.
      hls.on(Hls.Events.LEVEL_LOADED, (_, data) => {
        if (isVod && data.details) {
          const totalDur = data.details.totalduration;
          if (totalDur && isFinite(totalDur) && totalDur > 60) {
            setDuration(prev => Math.max(prev, totalDur));
          }
        }
      });
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) hls?.startLoad();
          else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls?.recoverMediaError();
          else {
            hls?.destroy(); hls = null;
            hlsRef.current = null;
            // If URL isn't an explicit .m3u8, it was pattern-matched or force-played.
            // Fall back to web overlay gracefully instead of showing a hard error.
            const isExplicitHls = currentUrl.toLowerCase().includes(".m3u8");
            if (!isExplicitHls) {
              setHlsFallbackToWeb(true);
            } else {
              // ── Record HLS fatal failure ──
              const pid = type === "channel" ? currentChannelIdRef.current : itemId;
              if (pid) {
                localStorage.setItem(`stream_err_${type}_${pid}`, Date.now().toString());
                localStorage.removeItem(`stream_ok_${type}_${pid}`);
              }
              video.src = currentUrl; video.load();
              video.addEventListener("loadedmetadata", tryPlay, { once: true });
              video.addEventListener("error", () => setError("Failed to load stream."), { once: true });
            }
          }
        }
      });
      hlsRef.current = hls;
    } else if (video.canPlayType("application/vnd.apple.mpegurl") || uType === "direct-video") {
      // Handle all direct video types (.mp4, .mkv, .avi, .webm, .ts, .mov, .flv, etc.)
      hlsRef.current = null;
      video.src = currentUrl; video.load();
      video.addEventListener("loadedmetadata", () => {
        // Always set position for VOD: resume if saved, otherwise force 0 (not live edge)
        if (type !== "channel") video.currentTime = pendingResumeRef.current > 5 ? pendingResumeRef.current : 0;
        tryPlay();
      }, { once: true });
      // Note: error handling is done by the persistent onError in the video events effect below
    } else {
      setError("Video format not supported in this browser.");
    }
    return () => { hls?.destroy(); hlsRef.current = null; video.removeAttribute("src"); video.load(); };
  }, [currentUrl]);

  // ── Video events ──────────────────────────────────────────────────────────
  useEffect(() => {
    const video = videoRef.current; if (!video) return;
    const clearBuf = () => { if (bufferingTimeoutRef.current) { clearTimeout(bufferingTimeoutRef.current); bufferingTimeoutRef.current = null; } };
    const onPlay      = () => { setIsPlaying(true); setIsAutoplayBlocked(false); };
    const onPause     = () => setIsPlaying(false);
    const onTimeUpdate = () => {
      setProgress(video.currentTime);
      if (itemId && type !== "channel" && video.currentTime - lastSavedProgressRef.current > 10) {
        lastSavedProgressRef.current = video.currentTime;
        updateProgressMutation.mutate({ itemType: type, itemId, data: { positionSeconds: Math.floor(video.currentTime), durationSeconds: Math.floor(video.duration || 0) } });
      }
    };
    const onDuration  = () => setDuration(video.duration);
    const onWaiting   = () => {
      setIsBuffering(true); clearBuf();
      bufferingTimeoutRef.current = setTimeout(() => setShowRetry(true), 15000);
    };
    const onPlaying   = () => {
      setIsBuffering(false); setShowRetry(false); setIsAutoplayBlocked(false); clearBuf();
      // ── Record successful playback ──
      const pid = type === "channel" ? currentChannelIdRef.current : itemId;
      if (pid) {
        localStorage.setItem(`stream_ok_${type}_${pid}`, Date.now().toString());
        localStorage.removeItem(`stream_err_${type}_${pid}`);
      }
    };
    const onError     = () => {
      // Use currentUrlRef for a fresh (non-stale) URL — the closure over detectedUrlType
      // can become stale if currentUrl changes without itemId/type changing.
      const activeUrl = currentUrlRef.current;
      if (!activeUrl) return; // cleanup fired with empty URL — ignore spurious error
      const isExplicitHls = activeUrl.toLowerCase().includes(".m3u8");
      const activeType = detectUrlType(activeUrl);
      if (!isExplicitHls && activeType !== "direct-video") {
        setHlsFallbackToWeb(true);
      } else {
        setError("Failed to load media stream.");
        // ── Record failure ──
        const pid = type === "channel" ? currentChannelIdRef.current : itemId;
        if (pid) {
          localStorage.setItem(`stream_err_${type}_${pid}`, Date.now().toString());
          localStorage.removeItem(`stream_ok_${type}_${pid}`);
        }
      }
      clearBuf();
    };
    const onEnterPiP  = () => setIsPiP(true);
    const onLeavePiP  = () => setIsPiP(false);

    video.addEventListener("play", onPlay); video.addEventListener("pause", onPause);
    video.addEventListener("timeupdate", onTimeUpdate); video.addEventListener("durationchange", onDuration);
    video.addEventListener("waiting", onWaiting); video.addEventListener("playing", onPlaying);
    video.addEventListener("error", onError);
    video.addEventListener("enterpictureinpicture", onEnterPiP); video.addEventListener("leavepictureinpicture", onLeavePiP);
    return () => {
      clearBuf();
      video.removeEventListener("play", onPlay); video.removeEventListener("pause", onPause);
      video.removeEventListener("timeupdate", onTimeUpdate); video.removeEventListener("durationchange", onDuration);
      video.removeEventListener("waiting", onWaiting); video.removeEventListener("playing", onPlaying);
      video.removeEventListener("error", onError);
      video.removeEventListener("enterpictureinpicture", onEnterPiP); video.removeEventListener("leavepictureinpicture", onLeavePiP);
    };
  }, [itemId, type]);

  useEffect(() => () => {
    const video = videoRef.current;
    if (itemId && type !== "channel" && video && video.currentTime > 0)
      updateProgressMutation.mutate({ itemType: type, itemId, data: { positionSeconds: Math.floor(video.currentTime), durationSeconds: Math.floor(video.duration || 0) } });
  }, [itemId, type]);

  // ── Fullscreen ────────────────────────────────────────────────────────────
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // type is the authoritative source: channels are live, movies/episodes are VOD.
  // Fallback to duration check only when type is ambiguous.
  const isLive = type === "channel" || (type !== "movie" && type !== "episode" && (duration === Infinity || isNaN(duration) || duration === 0));

  // Use the real duration from movie/episode metadata (passed as URL param) when HLS reports
  // wrong/short duration (e.g. IPTV providers serving VOD as live-manifest HLS with rolling window).
  // If knownDuration is available and larger than what HLS.js reports, prefer it for display.
  const displayDuration = knownDuration > 0 && (duration === 0 || !isFinite(duration) || knownDuration > duration)
    ? knownDuration
    : duration;

  // ── Keep isPlayingRef in sync so timer callbacks always read the latest value ─
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);

  // ── Ambient mode — draw video frames to canvas at ~30 fps ─────────────────
  useEffect(() => {
    if (!isAmbientMode) {
      if (ambientAnimRef.current) cancelAnimationFrame(ambientAnimRef.current);
      ambientAnimRef.current = null;
      return;
    }
    const draw = () => {
      const canvas = ambientCanvasRef.current;
      const video  = videoRef.current;
      if (canvas && video && video.readyState >= 2) {
        const ctx = canvas.getContext("2d");
        if (ctx) ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      }
      ambientAnimRef.current = requestAnimationFrame(draw);
    };
    ambientAnimRef.current = requestAnimationFrame(draw);
    return () => { if (ambientAnimRef.current) cancelAnimationFrame(ambientAnimRef.current); };
  }, [isAmbientMode]);

  // ── Controls auto-hide ────────────────────────────────────────────────────
  const scheduleHide = useCallback(() => {
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => setShowControls(false), 3000);
  }, []);

  const resetControlsTimer = useCallback(() => {
    if (isLocked) return;
    setShowControls(true);
    scheduleHide();
  }, [isLocked, scheduleHide]);

  // Auto-hide on initial mount
  useEffect(() => {
    scheduleHide();
    return () => { if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When video pauses → show controls & cancel timer; when it plays → restart timer
  useEffect(() => {
    if (isLocked) return;
    if (isPlaying) {
      scheduleHide();
    } else {
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
      setShowControls(true);
    }
  }, [isPlaying, isLocked, scheduleHide]);

  // ── Skip ─────────────────────────────────────────────────────────────────
  const doSkip = useCallback((side: "left" | "right") => {
    const video = videoRef.current; if (!video || isLive) return;
    video.currentTime = Math.max(0, Math.min(video.currentTime + (side === "right" ? skipSeconds : -skipSeconds), video.duration || 0));
    if (skipFlashTimerRef.current) clearTimeout(skipFlashTimerRef.current);
    setSkipFlash(prev => ({ side, count: prev?.side === side ? (prev.count + 1) : 1 }));
    skipFlashTimerRef.current = setTimeout(() => setSkipFlash(null), 700);
  }, [skipSeconds, isLive]);

  // ── Keyboard ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isLocked) return;
      switch (e.code) {
        case "Space": e.preventDefault(); togglePlay(); break;
        case "ArrowRight": doSkip("right"); break;
        case "ArrowLeft":  doSkip("left");  break;
        case "KeyF": e.preventDefault(); toggleFullscreen(); break;
        case "KeyM": e.preventDefault(); toggleMute(); break;
        case "ArrowUp": e.preventDefault(); { const v = Math.min(1, volume + 0.1); setVolume(v); setIsMuted(false); if (videoRef.current) videoRef.current.volume = v; } break;
        case "ArrowDown": e.preventDefault(); { const v = Math.max(0, volume - 0.1); setVolume(v); setIsMuted(v === 0); if (videoRef.current) videoRef.current.volume = v; } break;
        case "Escape": if (document.fullscreenElement) document.exitFullscreen(); break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isLocked, doSkip]);

  // ── Actions ───────────────────────────────────────────────────────────────
  const togglePlay = () => {
    const v = videoRef.current; if (!v) return;
    if (isAutoplayBlocked || (!isPlaying && v.paused)) { v.play().catch(() => {}); setIsAutoplayBlocked(false); }
    else v.pause();
  };
  const handleSeek = (value: number[]) => {
    if (videoRef.current) { videoRef.current.currentTime = value[0]; setProgress(value[0]); }
  };
  const handleVolume = (value: number[]) => {
    const v = value[0]; setVolume(v); setIsMuted(v === 0);
    if (videoRef.current) videoRef.current.volume = v;
  };
  const toggleMute = () => {
    if (videoRef.current) { const m = !isMuted; setIsMuted(m); videoRef.current.volume = m ? 0 : volume; }
  };
  const openVolumeSlider = () => {
    setShowVolumeSlider(true);
    if (volumeSliderTimerRef.current) clearTimeout(volumeSliderTimerRef.current);
    volumeSliderTimerRef.current = setTimeout(() => setShowVolumeSlider(false), 3000);
  };
  const keepVolumeSliderOpen = () => {
    if (volumeSliderTimerRef.current) clearTimeout(volumeSliderTimerRef.current);
    volumeSliderTimerRef.current = setTimeout(() => setShowVolumeSlider(false), 3000);
  };
  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await (containerRef.current || document.documentElement).requestFullscreen();
      try { await (screen.orientation as any).lock?.("landscape"); } catch {}
    } else {
      await document.exitFullscreen();
      try { screen.orientation.unlock?.(); } catch {}
    }
  };
  const togglePiP = async () => {
    const v = videoRef.current; if (!v) return;
    try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else await v.requestPictureInPicture(); } catch {}
  };
  const toggleLock = () => {
    setIsLocked(prev => {
      if (!prev) setShowControls(false);
      else { setShowControls(true); controlsTimeoutRef.current = setTimeout(() => setShowControls(false), 3000); }
      return !prev;
    });
  };

  // ── Playback speed ────────────────────────────────────────────────────────
  const applyPlaybackSpeed = (speed: number) => {
    setPlaybackSpeed(speed);
    if (videoRef.current) videoRef.current.playbackRate = speed;
  };

  // ── Sleep timer ───────────────────────────────────────────────────────────
  const applySleepTimer = (minutes: number | null) => {
    setSleepTimer(minutes);
    if (sleepTimerRef.current) { clearInterval(sleepTimerRef.current); sleepTimerRef.current = null; }
    if (minutes === null) { setSleepRemaining(null); return; }
    setSleepRemaining(minutes * 60);
  };

  useEffect(() => {
    if (sleepTimer === null || sleepRemaining === null) return;
    if (sleepTimerRef.current) clearInterval(sleepTimerRef.current);
    sleepTimerRef.current = setInterval(() => {
      setSleepRemaining(prev => {
        if (prev === null || prev <= 1) {
          if (sleepTimerRef.current) clearInterval(sleepTimerRef.current);
          videoRef.current?.pause();
          setSleepTimer(null);
          toast({ title: "Sleep timer ended", description: "Playback has been paused." });
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => { if (sleepTimerRef.current) clearInterval(sleepTimerRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleepTimer]);

  // ── Subtitle ::cue styles (applied from localStorage prefs) ───────────────
  useEffect(() => {
    const bgMap: Record<string, string> = {
      none: "transparent",
      semi: "rgba(0,0,0,0.65)",
      solid: "rgba(0,0,0,1)",
    };
    const bg = bgMap[subtitleBackground] ?? "transparent";
    const existing = document.getElementById("__subtitle-cue-style__");
    if (existing) existing.remove();
    const style = document.createElement("style");
    style.id = "__subtitle-cue-style__";
    style.textContent = `::cue { font-size: ${subtitleFontSize} !important; color: ${subtitleColor} !important; background: ${bg} !important; }`;
    document.head.appendChild(style);
    return () => { style.remove(); };
  }, [subtitleFontSize, subtitleColor, subtitleBackground]);

  // ── Aspect ratio ──────────────────────────────────────────────────────────
  const getVideoStyle = (): React.CSSProperties => {
    switch (aspectRatio) {
      case "4:3":    return { width: "100%", height: "100%", objectFit: "contain", aspectRatio: "4/3", maxWidth: "calc(100vh * 4 / 3)" };
      case "stretch": return { width: "100%", height: "100%", objectFit: "fill" };
      case "fit":    return { width: "100%", height: "100%", objectFit: "cover" };
      default:       return { width: "100%", height: "100%", objectFit: "contain" };
    }
  };

  // ── Quality selector ──────────────────────────────────────────────────────
  const applyQuality = (levelIndex: number) => {
    setSelectedQuality(levelIndex);
    if (hlsRef.current) hlsRef.current.currentLevel = levelIndex;
  };

  // ── Audio track ───────────────────────────────────────────────────────────
  const applyAudioTrack = (trackId: number) => {
    setSelectedAudio(trackId);
    if (hlsRef.current) hlsRef.current.audioTrack = trackId;
  };

  // ── Subtitle track ────────────────────────────────────────────────────────
  const applySubtitle = (trackIndex: number) => {
    setSelectedSubtitle(trackIndex);
    if (hlsRef.current) {
      hlsRef.current.subtitleTrack = trackIndex;
      hlsRef.current.subtitleDisplay = trackIndex >= 0;
    }
  };

  // ── Settings Sheet UI ─────────────────────────────────────────────────────
  const speedOptions = [0.5, 0.75, 1, 1.25, 1.5, 2];
  const sleepOptions: Array<{ label: string; value: number | null }> = [
    { label: "Off", value: null },
    { label: "15 min", value: 15 },
    { label: "30 min", value: 30 },
    { label: "60 min", value: 60 },
  ];
  const aspectOptions: Array<{ label: string; value: "default" | "4:3" | "stretch" | "fit" }> = [
    { label: "Default", value: "default" },
    { label: "4:3", value: "4:3" },
    { label: "Stretch", value: "stretch" },
    { label: "Fit", value: "fit" },
  ];


  const formatSleepRemaining = (secs: number) => {
    const m = Math.floor(secs / 60), s = secs % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  // ── Shared settings styles ─────────────────────────────────────────────────
  const sSelectStyle: React.CSSProperties = {
    background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 10, color: "white", fontSize: 13, fontWeight: 600,
    padding: "7px 32px 7px 12px", cursor: "pointer", outline: "none",
    appearance: "none", WebkitAppearance: "none",
    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='rgba(255,255,255,0.45)' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E")`,
    backgroundRepeat: "no-repeat", backgroundPosition: "right 10px center",
  };
  const sRowStyle: React.CSSProperties = {
    display: "flex", alignItems: "center", justifyContent: "space-between",
    gap: 12, padding: "13px 14px",
    borderBottom: "1px solid rgba(255,255,255,0.05)",
  };
  const sIconBox = (active = false): React.CSSProperties => ({
    width: 30, height: 30, borderRadius: 8, flexShrink: 0,
    display: "flex", alignItems: "center", justifyContent: "center",
    background: active ? "rgba(225,29,72,0.15)" : "rgba(255,255,255,0.06)",
    border: `1px solid ${active ? "rgba(225,29,72,0.3)" : "rgba(255,255,255,0.09)"}`,
    color: active ? "hsl(var(--primary))" : "rgba(255,255,255,0.55)",
  });
  const sLabel: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: "rgba(255,255,255,0.9)" };
  const sSub: React.CSSProperties = { fontSize: 11, color: "rgba(255,255,255,0.38)", marginTop: 2 };
  const sCard: React.CSSProperties = {
    background: "rgba(255,255,255,0.04)", borderRadius: 14,
    border: "1px solid rgba(255,255,255,0.07)", overflow: "hidden",
  };
  const sSectionLabel: React.CSSProperties = {
    fontSize: 10, fontWeight: 700, color: "rgba(255,255,255,0.28)",
    letterSpacing: "0.1em", textTransform: "uppercase",
    display: "block", marginBottom: 8,
  };

  const SettingsSheet = (
    <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
      <SheetContent side="bottom" style={{ background: "linear-gradient(160deg,#161616 0%,#111 100%)", borderTop: "1px solid rgba(255,255,255,0.07)", color: "white", maxHeight: "85vh", overflowY: "auto", padding: 0 }}>

        {/* ── Header ── */}
        <SheetHeader style={{ padding: "18px 16px 14px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          <SheetTitle style={{ display: "flex", alignItems: "center", gap: 10, margin: 0 }}>
            <div style={{ width: 36, height: 36, borderRadius: 11, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <Settings style={{ width: 16, height: 16, color: "rgba(255,255,255,0.65)" }} />
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: "white", lineHeight: 1.2 }}>Player Settings</div>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.38)", fontWeight: 400, marginTop: 2 }}>Customise your experience</div>
            </div>
          </SheetTitle>
        </SheetHeader>

        <div style={{ padding: "16px 16px 28px", display: "flex", flexDirection: "column", gap: 20 }}>

          {/* ── PLAYBACK ── */}
          <div>
            <span style={sSectionLabel}>Playback</span>
            <div style={sCard}>

              {/* Quality */}
              {hlsLevels.length > 0 && (
                <div style={sRowStyle}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={sIconBox()}><Zap style={{ width: 14, height: 14 }} /></div>
                    <span style={sLabel}>Quality</span>
                  </div>
                  <select value={selectedQuality} onChange={e => applyQuality(Number(e.target.value))} style={sSelectStyle}>
                    <option value={-1} style={{ background: "#1a1a1a" }}>Auto</option>
                    {hlsLevels.map(lvl => (
                      <option key={lvl.index} value={lvl.index} style={{ background: "#1a1a1a" }}>
                        {lvl.height > 0 ? `${lvl.height}p` : `Level ${lvl.index + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Speed (VOD only) */}
              {type !== "channel" && (
                <div style={sRowStyle}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={sIconBox()}><Gauge style={{ width: 14, height: 14 }} /></div>
                    <div>
                      <div style={sLabel}>Speed</div>
                      <div style={sSub}>{playbackSpeed}× current</div>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 5, flexWrap: "wrap", justifyContent: "flex-end" }}>
                    {speedOptions.map(s => (
                      <button key={s} onClick={() => applyPlaybackSpeed(s)} style={{
                        padding: "4px 10px", borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: "pointer", transition: "all 0.15s",
                        background: playbackSpeed === s ? "hsl(var(--primary))" : "rgba(255,255,255,0.06)",
                        border: `1px solid ${playbackSpeed === s ? "hsl(var(--primary))" : "rgba(255,255,255,0.1)"}`,
                        color: playbackSpeed === s ? "white" : "rgba(255,255,255,0.6)",
                      }}>{s}×</button>
                    ))}
                  </div>
                </div>
              )}

              {/* Aspect Ratio */}
              <div style={{ ...sRowStyle, borderBottom: "none" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={sIconBox()}><Monitor style={{ width: 14, height: 14 }} /></div>
                  <span style={sLabel}>Aspect Ratio</span>
                </div>
                <select value={aspectRatio} onChange={e => setAspectRatio(e.target.value as typeof aspectRatio)} style={sSelectStyle}>
                  {aspectOptions.map(opt => (
                    <option key={opt.value} value={opt.value} style={{ background: "#1a1a1a" }}>{opt.label}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* ── AUDIO ── */}
          {hlsAudioTracks.length > 1 && (
            <div>
              <span style={sSectionLabel}>Audio</span>
              <div style={sCard}>
                <div style={{ ...sRowStyle, borderBottom: "none" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={sIconBox()}><Music2 style={{ width: 14, height: 14 }} /></div>
                    <span style={sLabel}>Audio Track</span>
                  </div>
                  <select value={selectedAudio} onChange={e => applyAudioTrack(Number(e.target.value))} style={sSelectStyle}>
                    {hlsAudioTracks.map(track => (
                      <option key={track.id} value={track.id} style={{ background: "#1a1a1a" }}>{track.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* ── SUBTITLES ── */}
          <div>
            <span style={sSectionLabel}>Subtitles</span>
            <div style={sCard}>
              {/* Track selector — always show (Off + HLS tracks if available) */}
              <div style={sRowStyle}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={sIconBox(selectedSubtitle !== -1)}><Captions style={{ width: 14, height: 14 }} /></div>
                  <div>
                    <div style={sLabel}>Track</div>
                    <div style={sSub}>{hlsSubtitleTracks.length === 0 ? "No tracks in stream" : `${hlsSubtitleTracks.length} track${hlsSubtitleTracks.length > 1 ? "s" : ""} available`}</div>
                  </div>
                </div>
                <select
                  value={selectedSubtitle}
                  onChange={e => applySubtitle(Number(e.target.value))}
                  style={{ ...sSelectStyle, opacity: hlsSubtitleTracks.length === 0 ? 0.4 : 1 }}
                  disabled={hlsSubtitleTracks.length === 0}
                >
                  <option value={-1} style={{ background: "#1a1a1a" }}>Off</option>
                  {hlsSubtitleTracks.map(track => (
                    <option key={track.id} value={track.id} style={{ background: "#1a1a1a" }}>{track.name}</option>
                  ))}
                </select>
              </div>

              {/* Font size */}
              <div style={sRowStyle}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={sIconBox()}><span style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.55)" }}>Aa</span></div>
                  <span style={sLabel}>Font Size</span>
                </div>
                <select
                  value={subtitleFontSize}
                  onChange={e => { setSubtitleFontSize(e.target.value); localStorage.setItem("subtitleFontSize", e.target.value); }}
                  style={sSelectStyle}
                >
                  <option value="14px" style={{ background: "#1a1a1a" }}>Small</option>
                  <option value="18px" style={{ background: "#1a1a1a" }}>Medium</option>
                  <option value="22px" style={{ background: "#1a1a1a" }}>Large</option>
                  <option value="28px" style={{ background: "#1a1a1a" }}>X-Large</option>
                </select>
              </div>

              {/* Color */}
              <div style={sRowStyle}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={sIconBox()}>
                    <div style={{ width: 10, height: 10, borderRadius: "50%", background: subtitleColor === "white" ? "white" : subtitleColor, border: "1px solid rgba(255,255,255,0.2)" }} />
                  </div>
                  <span style={sLabel}>Text Color</span>
                </div>
                <select
                  value={subtitleColor}
                  onChange={e => { setSubtitleColor(e.target.value); localStorage.setItem("subtitleColor", e.target.value); }}
                  style={sSelectStyle}
                >
                  <option value="white" style={{ background: "#1a1a1a" }}>White</option>
                  <option value="yellow" style={{ background: "#1a1a1a" }}>Yellow</option>
                  <option value="lime" style={{ background: "#1a1a1a" }}>Green</option>
                  <option value="cyan" style={{ background: "#1a1a1a" }}>Cyan</option>
                </select>
              </div>

              {/* Background */}
              <div style={{ ...sRowStyle, borderBottom: "none" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={sIconBox()}>
                    <div style={{ width: 14, height: 10, borderRadius: 3, background: subtitleBackground === "none" ? "transparent" : subtitleBackground === "semi" ? "rgba(0,0,0,0.6)" : "#000", border: "1px solid rgba(255,255,255,0.25)" }} />
                  </div>
                  <span style={sLabel}>Background</span>
                </div>
                <select
                  value={subtitleBackground}
                  onChange={e => { setSubtitleBg(e.target.value); localStorage.setItem("subtitleBackground", e.target.value); }}
                  style={sSelectStyle}
                >
                  <option value="none" style={{ background: "#1a1a1a" }}>None</option>
                  <option value="semi" style={{ background: "#1a1a1a" }}>Semi-dark</option>
                  <option value="solid" style={{ background: "#1a1a1a" }}>Solid black</option>
                </select>
              </div>
            </div>
          </div>

          {/* ── DISPLAY ── */}
          <div>
            <span style={sSectionLabel}>Display</span>
            <div style={sCard}>
              <div style={{ ...sRowStyle, borderBottom: "none" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={sIconBox(isAmbientMode)}><Sparkles style={{ width: 14, height: 14 }} /></div>
                  <div>
                    <div style={sLabel}>Ambient Mode</div>
                    <div style={sSub}>Video colours glow behind the player</div>
                  </div>
                </div>
                {/* Toggle switch */}
                <div onClick={() => setIsAmbientMode(p => !p)} style={{ width: 46, height: 26, borderRadius: 999, cursor: "pointer", flexShrink: 0, position: "relative", transition: "background 0.25s",
                  background: isAmbientMode ? "hsl(var(--primary))" : "rgba(255,255,255,0.15)",
                  border: `1px solid ${isAmbientMode ? "hsl(var(--primary))" : "rgba(255,255,255,0.18)"}`,
                }}>
                  <div style={{ position: "absolute", top: 3, width: 18, height: 18, borderRadius: "50%", background: "white", boxShadow: "0 1px 4px rgba(0,0,0,0.35)", transition: "left 0.25s",
                    left: isAmbientMode ? 23 : 3,
                  }} />
                </div>
              </div>
            </div>
          </div>

          {/* ── TIMER ── */}
          <div>
            <span style={sSectionLabel}>Timer</span>
            <div style={sCard}>
              <div style={{ ...sRowStyle, borderBottom: "none" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={sIconBox(sleepTimer !== null)}><Moon style={{ width: 14, height: 14 }} /></div>
                  <div>
                    <div style={sLabel}>Sleep Timer</div>
                    {sleepRemaining !== null && (
                      <div style={{ ...sSub, color: "hsl(var(--primary))" }}>Ends in {formatSleepRemaining(sleepRemaining)}</div>
                    )}
                  </div>
                </div>
                <select value={sleepTimer ?? "null"} onChange={e => applySleepTimer(e.target.value === "null" ? null : Number(e.target.value))} style={sSelectStyle}>
                  {sleepOptions.map(opt => (
                    <option key={opt.label} value={opt.value ?? "null"} style={{ background: "#1a1a1a" }}>{opt.label}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

        </div>
      </SheetContent>
    </Sheet>
  );

  // ── Tap handler ───────────────────────────────────────────────────────────
  const handleScreenTap = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    if (isLocked) return;
    if (isAutoplayBlocked) { videoRef.current?.play().catch(() => {}); setIsAutoplayBlocked(false); return; }
    const container = containerRef.current; if (!container) return;
    const rect = container.getBoundingClientRect();
    const clientX = "touches" in e
      ? (e as React.TouchEvent).changedTouches[0]?.clientX ?? rect.left + rect.width / 2
      : (e as React.MouseEvent).clientX;
    const side: "left" | "right" = clientX < rect.left + rect.width / 2 ? "left" : "right";
    const now = Date.now(); const last = lastTapRef.current;
    if (last && now - last.time < 300 && last.side === side) {
      lastTapRef.current = null; doSkip(side);
    } else {
      lastTapRef.current = { time: now, side };
      setTimeout(() => {
        if (lastTapRef.current && lastTapRef.current.time === now) {
          lastTapRef.current = null;
          // Both portrait & landscape: tap toggles controls
          if (showControls) setShowControls(false);
          else resetControlsTimer();
        }
      }, 300);
    }
  }, [isLocked, isAutoplayBlocked, doSkip, showControls, resetControlsTimer]);

  // ── Swipe-to-seek ─────────────────────────────────────────────────────────
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (isLocked) return;
    const t = e.touches[0]; touchStartRef.current = { x: t.clientX, y: t.clientY };
  }, [isLocked]);

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    if (isLocked || !touchStartRef.current || isLive) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) <= Math.abs(dy)) return;
    const video = videoRef.current; if (!video || !duration || !isFinite(duration)) return;
    const containerW = containerRef.current?.offsetWidth || 400;
    const seekDelta = (dx / containerW) * (duration / 4);
    const newTime = Math.max(0, Math.min(video.currentTime + seekDelta, duration));
    video.currentTime = newTime; setProgress(newTime);
    if (seekHintTimerRef.current) clearTimeout(seekHintTimerRef.current);
    setSeekHint({ delta: seekDelta });
    seekHintTimerRef.current = setTimeout(() => setSeekHint(null), 700);
  }, [isLocked, isLive, duration]);

  const formatTime = (s: number) => {
    if (!s || isNaN(s) || !isFinite(s)) return "00:00";
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
    if (h > 0) return `${h}:${m.toString().padStart(2,"0")}:${sec.toString().padStart(2,"0")}`;
    return `${m.toString().padStart(2,"0")}:${sec.toString().padStart(2,"0")}`;
  };

  const pipSupported = typeof document !== "undefined" && "pictureInPictureEnabled" in document && (document as any).pictureInPictureEnabled;

  const safeTop    = "max(16px, env(safe-area-inset-top))";
  const safeBottom = "max(16px, env(safe-area-inset-bottom))";
  const safeSide   = "max(16px, env(safe-area-inset-left))";

  // ── Shared style helpers ──────────────────────────────────────────────────
  const btnSize = isMobile ? 40 : 44;
  const ctrlBtn = (active = false): React.CSSProperties => ({
    width: btnSize, height: btnSize, borderRadius: "50%",
    display: "flex", alignItems: "center", justifyContent: "center",
    background: active ? "hsl(var(--primary))" : "rgba(255,255,255,0.1)", backdropFilter: "blur(8px)",
    border: `1px solid ${active ? "hsl(var(--primary))" : "rgba(255,255,255,0.18)"}`,
    color: "white", cursor: "pointer", transition: "all 0.2s", flexShrink: 0,
  });
  const ctrlBtnDark = (active = false): React.CSSProperties => ({
    ...ctrlBtn(active),
    background: active ? "hsl(var(--primary))" : "rgba(0,0,0,0.45)",
  });
  const navBtnStyle = (disabled: boolean): React.CSSProperties => ({
    width: btnSize, height: btnSize, borderRadius: "50%",
    display: "flex", alignItems: "center", justifyContent: "center",
    background: disabled ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.12)",
    border: "1px solid rgba(255,255,255,0.15)",
    color: disabled ? "rgba(255,255,255,0.25)" : "white",
    cursor: disabled ? "not-allowed" : "pointer",
    transition: "all 0.2s", flexShrink: 0,
  });
  const navBtnDark = (disabled: boolean): React.CSSProperties => ({
    ...navBtnStyle(disabled),
    background: disabled ? "rgba(0,0,0,0.25)" : "rgba(0,0,0,0.55)",
  });

  // ── Shared overlays (buffering, autoplay, error) used in both layouts ─────
  const BufferingOverlay = isBuffering && !error && !isAutoplayBlocked ? (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", pointerEvents: showRetry ? "auto" : "none", zIndex: 20, gap: 20 }}>
      <Loader2 style={{ width: 52, height: 52, color: "hsl(var(--primary))", animation: "spin 1s linear infinite" }} />
      {showRetry && (
        <button onClick={retryPlayback} style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 24px", borderRadius: 10, background: "rgba(0,0,0,0.7)", border: "1px solid rgba(255,255,255,0.25)", color: "white", cursor: "pointer", fontSize: 14, fontWeight: 600, backdropFilter: "blur(8px)" }}>
          <RotateCcw style={{ width: 16, height: 16 }} /> Retry
        </button>
      )}
    </div>
  ) : null;

  const AutoplayOverlay = isAutoplayBlocked && !error ? (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", zIndex: 20, gap: 14, cursor: "pointer" }}
      onClick={() => { videoRef.current?.play().catch(() => {}); setIsAutoplayBlocked(false); }}>
      <div style={{ width: 72, height: 72, borderRadius: "50%", background: "hsl(var(--primary))", boxShadow: "0 0 40px rgba(225,29,72,0.7)", display: "flex", alignItems: "center", justifyContent: "center", animation: "pulse 1.5s ease-in-out infinite" }}>
        <Play style={{ width: 32, height: 32, color: "white", marginLeft: 4 }} />
      </div>
      <span style={{ color: "rgba(255,255,255,0.9)", fontSize: 14, fontWeight: 600, textShadow: "0 2px 8px rgba(0,0,0,0.8)" }}>Tap to Play</span>
    </div>
  ) : null;

  const ErrorOverlay = error ? (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.85)", zIndex: 50 }}>
      <div style={{ padding: 24, borderRadius: 16, background: "rgba(220,38,38,0.15)", border: "1px solid rgba(220,38,38,0.4)", textAlign: "center", maxWidth: 340, margin: "0 16px" }}>
        <h3 style={{ fontSize: 18, fontWeight: 700, color: "white", marginBottom: 8 }}>Playback Error</h3>
        <p style={{ color: "#ccc", marginBottom: 20, fontSize: 13 }}>{error}</p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <button onClick={retryPlayback} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 18px", borderRadius: 10, background: "hsl(var(--primary))", border: "none", color: "white", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
            <RotateCcw style={{ width: 14, height: 14 }} /> Retry
          </button>
          {detectedUrlType === "direct-video" && (
            <button onClick={() => window.open(currentUrl, "_blank")} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 18px", borderRadius: 10, background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)", color: "white", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
              🔗 Open in Browser
            </button>
          )}
          <button onClick={() => navigate(fromPage)} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 18px", borderRadius: 10, background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)", color: "white", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
            <ArrowLeft style={{ width: 14, height: 14 }} /> Go Back
          </button>
        </div>
      </div>
    </div>
  ) : null;

  // FTP / Web URL — can't play directly; show copy + open options (+ Try as Stream for web)
  const FtpWebOverlay = (detectedUrlType === "ftp" || hlsFallbackToWeb || (detectedUrlType === "web" && !forcePlayAsStream)) ? (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.92)", zIndex: 50 }}>
      <div style={{ padding: 28, borderRadius: 16, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.15)", textAlign: "center", maxWidth: 420, margin: "0 16px" }}>
        {/* Icon */}
        <div style={{ width: 48, height: 48, borderRadius: "50%", background: detectedUrlType === "ftp" ? "rgba(251,191,36,0.12)" : "rgba(168,85,247,0.12)", border: `1px solid ${detectedUrlType === "ftp" ? "rgba(251,191,36,0.3)" : "rgba(168,85,247,0.3)"}`, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
          <span style={{ fontSize: 22 }}>{detectedUrlType === "ftp" ? "📁" : "🌐"}</span>
        </div>
        {/* Label */}
        <div style={{ fontSize: 11, fontWeight: 700, color: detectedUrlType === "ftp" ? "rgba(251,191,36,0.7)" : "rgba(168,85,247,0.8)", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 8 }}>
          {detectedUrlType === "ftp" ? "FTP Link" : "Web URL"}
        </div>
        {/* URL pill */}
        <div style={{ background: "rgba(0,0,0,0.4)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, padding: "8px 12px", marginBottom: 14, overflow: "hidden" }}>
          <p style={{ color: "#9ca3af", margin: 0, fontSize: 11, wordBreak: "break-all", fontFamily: "monospace", lineHeight: 1.5, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{currentUrl}</p>
        </div>
        {/* Description */}
        <p style={{ color: "rgba(255,255,255,0.35)", fontSize: 12, marginBottom: 20, lineHeight: 1.5 }}>
          {detectedUrlType === "ftp"
            ? "FTP links cannot play in a browser. Copy the URL to use in your FTP client."
            : "This looks like a web page URL. Open it in your browser, or try playing it as a stream."}
        </p>
        {/* Buttons */}
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <button onClick={() => { navigator.clipboard?.writeText(currentUrl); toast({ title: "URL copied!" }); }}
            style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "9px 18px", borderRadius: 10, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.18)", color: "white", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
            📋 Copy URL
          </button>
          <button onClick={() => window.open(currentUrl, "_blank")}
            style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "9px 18px", borderRadius: 10, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.18)", color: "white", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
            🔗 Open in Browser
          </button>
          {(detectedUrlType === "web" || hlsFallbackToWeb) && (
            <>
              <button onClick={() => setShowIframeEmbed(true)}
                style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "9px 18px", borderRadius: 10, background: "hsl(var(--primary))", border: "none", color: "white", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
                📺 Watch in App
              </button>
              <button onClick={() => { setHlsFallbackToWeb(false); setForcePlayAsStream(true); }}
                style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "9px 18px", borderRadius: 10, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.18)", color: "white", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
                ▶ Try as Stream
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  ) : null;

  // Iframe embed overlay — shows when user clicks "Watch in App"
  const IframeEmbedOverlay = showIframeEmbed ? (
    <div style={{ position: "absolute", inset: 0, zIndex: 60, background: "#000", display: "flex", flexDirection: "column" }}>
      {/* Top bar */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", background: "rgba(0,0,0,0.8)", borderBottom: "1px solid rgba(255,255,255,0.1)", flexShrink: 0 }}>
        <button
          onClick={() => setShowIframeEmbed(false)}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 8, background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)", color: "white", cursor: "pointer", fontSize: 12, fontWeight: 600 }}
        >
          <ArrowLeft style={{ width: 13, height: 13 }} /> Back
        </button>
        <span style={{ fontSize: 13, color: "rgba(255,255,255,0.6)", fontWeight: 600, flex: 1, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
          {currentTitle}
        </span>
        <button
          onClick={() => window.open(currentUrl, "_blank")}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 8, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.15)", color: "rgba(255,255,255,0.7)", cursor: "pointer", fontSize: 11 }}
        >
          🔗 Open in Browser
        </button>
      </div>
      {/* iframe */}
      <iframe
        src={currentUrl}
        style={{ flex: 1, border: "none", width: "100%", background: "#000" }}
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
        allowFullScreen
        referrerPolicy="no-referrer-when-downgrade"
        title={currentTitle}
      />
    </div>
  ) : null;

  const SkipFlashOverlay = skipFlash ? (
    <div style={{ position: "absolute", top: 0, bottom: 0, [skipFlash.side === "left" ? "left" : "right"]: 0, width: "40%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, background: "rgba(255,255,255,0.08)", borderRadius: skipFlash.side === "left" ? "0 999px 999px 0" : "999px 0 0 999px", zIndex: 15, pointerEvents: "none", animation: "fadeIn 0.15s ease" }}>
      {skipFlash.side === "left" ? <SkipBack style={{ width: 38, height: 38, color: "white" }} /> : <SkipForward style={{ width: 38, height: 38, color: "white" }} />}
      <span style={{ color: "white", fontSize: 17, fontWeight: 700, textShadow: "0 2px 8px rgba(0,0,0,0.8)" }}>
        {skipFlash.side === "left" ? "-" : "+"}{skipSeconds * skipFlash.count}s
      </span>
    </div>
  ) : null;

  const SeekHintOverlay = seekHint ? (
    <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", padding: "10px 20px", borderRadius: 12, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.2)", zIndex: 16, pointerEvents: "none", animation: "fadeIn 0.15s ease" }}>
      <span style={{ color: "white", fontSize: 15, fontWeight: 700 }}>{seekHint.delta >= 0 ? "▶" : "◀"} {formatTime(progress)}</span>
    </div>
  ) : null;

  // Live badge
  const LiveBadge = (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 4, background: "hsl(var(--primary))", color: "white", fontSize: 11, fontWeight: 700, letterSpacing: 0.5, boxShadow: "0 0 10px rgba(225,29,72,0.7)" }}>
      <span style={{ width: 6, height: 6, borderRadius: "50%", background: "white", display: "inline-block" }} />
      LIVE
    </span>
  );

  const SeekBar = isLive ? (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div style={{ flex: 1, height: 3, background: "rgba(255,255,255,0.1)", borderRadius: 99, overflow: "hidden", position: "relative", boxShadow: "0 0 6px rgba(225,29,72,0.3)" }}>
        <div style={{
          position: "absolute", inset: 0, borderRadius: 99,
          background: "linear-gradient(90deg, hsl(var(--primary)) 0%, #ff6b8a 60%, hsl(var(--primary)) 100%)",
          backgroundSize: "200% 100%",
          animation: "liveBarShimmer 2.5s linear infinite",
        }} />
      </div>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 6px", borderRadius: 99, background: "hsl(var(--primary))", color: "white", fontSize: 9, fontWeight: 800, whiteSpace: "nowrap", letterSpacing: 1, boxShadow: "0 0 8px rgba(225,29,72,0.5)" }}>
        <span style={{ width: 4, height: 4, borderRadius: "50%", background: "white", display: "inline-block", opacity: 0.9, animation: "pulse 1.2s ease-in-out infinite" }} />
        LIVE
      </span>
    </div>
  ) : (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <span style={{ color: "rgba(255,255,255,0.7)", fontSize: 11, fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{formatTime(progress)}</span>
      <div style={{ flex: 1 }}>
        <Slider value={[progress]} max={isFinite(displayDuration) && displayDuration > 0 ? displayDuration : 100} step={1}
          className="cursor-pointer [&>span:first-child]:bg-white/20 [&_[role=slider]]:bg-primary [&_[role=slider]]:border-primary [&_[role=slider]]:w-4 [&_[role=slider]]:h-4"
          onValueChange={handleSeek} />
      </div>
      <span style={{ color: "rgba(255,255,255,0.7)", fontSize: 11, fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{formatTime(displayDuration)}</span>
    </div>
  );

  const styles = `
    @keyframes fadeIn { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }
    @keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:0.4; } }
    @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    @keyframes liveRing {
      0% { box-shadow: 0 0 0 0 rgba(225,29,72,0.7), 0 0 22px rgba(225,29,72,0.55); }
      70% { box-shadow: 0 0 0 10px rgba(225,29,72,0), 0 0 22px rgba(225,29,72,0.55); }
      100% { box-shadow: 0 0 0 0 rgba(225,29,72,0), 0 0 22px rgba(225,29,72,0.55); }
    }
    @keyframes liveBarShimmer {
      0% { background-position: -200% center; }
      100% { background-position: 200% center; }
    }
    .ctrl-btn-press:active { transform: scale(0.88); }
  `;

  // ══════════════════════════════════════════════════════════════════════════
  // PORTRAIT MOBILE LAYOUT — 2-panel (video top + controls bottom)
  // ══════════════════════════════════════════════════════════════════════════
  if (isMobile && isPortrait && !isFullscreen) {
    return (
      <div
        ref={containerRef}
        style={{ position: "fixed", inset: 0, background: "#0a0a0a", zIndex: 100, display: "flex", flexDirection: "column", userSelect: "none", overflow: "hidden" }}
        onMouseMove={resetControlsTimer}
        onMouseLeave={() => isPlayingRef.current && !isLocked && setShowControls(false)}
      >
        <style>{styles}</style>
        {LockDialog}

        {/* ── Header bar — title always visible, icon buttons hide/show ── */}
        <div style={{
          paddingTop: safeTop, paddingLeft: safeSide, paddingRight: safeSide, paddingBottom: 8,
          background: "rgba(10,10,10,0.98)",
          display: "flex", alignItems: "center", gap: 8, flexShrink: 0,
          borderBottom: "1px solid rgba(255,255,255,0.06)",
        }}>
          <button onClick={() => navigate(fromPage)} style={{ width: 30, height: 30, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", color: "white", cursor: "pointer", flexShrink: 0 }}>
            <ArrowLeft style={{ width: 14, height: 14 }} />
          </button>
          <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 7 }}>
            <span style={{ color: "white", fontWeight: 700, fontSize: 13, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{currentTitle}</span>
            {type === "channel" && chCurrentIndex >= 0 && (
              <span style={{ color: "rgba(255,255,255,0.4)", fontSize: 10, whiteSpace: "nowrap", flexShrink: 0 }}>Ch {chCurrentIndex + 1}</span>
            )}
          </div>
          <div style={{
            display: "flex", alignItems: "center", gap: 4,
            opacity: showControls ? 1 : 0,
            pointerEvents: showControls ? "auto" : "none",
            transition: "opacity 0.25s ease",
          }}>
            <button onClick={activateMiniPlayer} style={{ width: 30, height: 30, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", color: "rgba(255,255,255,0.75)", cursor: "pointer" }} title="Mini Player">
              <Minimize2 style={{ width: 13, height: 13 }} />
            </button>
            {pipSupported && (
              <button onClick={togglePiP} style={{ width: 30, height: 30, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: isPiP ? "hsl(var(--primary))" : "rgba(255,255,255,0.08)", border: `1px solid ${isPiP ? "hsl(var(--primary))" : "rgba(255,255,255,0.12)"}`, color: "rgba(255,255,255,0.75)", cursor: "pointer" }} title={isPiP ? "Exit PiP" : "PiP"}>
                <PictureInPicture2 style={{ width: 13, height: 13 }} />
              </button>
            )}
            <button onClick={toggleLock} style={{ width: 30, height: 30, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: isLocked ? "hsl(var(--primary))" : "rgba(255,255,255,0.08)", border: `1px solid ${isLocked ? "hsl(var(--primary))" : "rgba(255,255,255,0.12)"}`, color: "rgba(255,255,255,0.75)", cursor: "pointer" }} title={isLocked ? "Unlock" : "Lock"}>
              {isLocked ? <Lock style={{ width: 13, height: 13 }} /> : <Unlock style={{ width: 13, height: 13 }} />}
            </button>
            <button onClick={() => setSettingsOpen(true)} style={{ width: 30, height: 30, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", color: "rgba(255,255,255,0.75)", cursor: "pointer" }} title="Settings">
              <Settings style={{ width: 13, height: 13 }} />
            </button>
          </div>
        </div>

        {/* ── Video area — fixed 16:9 ratio ─────────────────────────────── */}
        <div style={{ width: "100%", aspectRatio: "16/9", position: "relative", flexShrink: 0, background: "#000" }}>
          {/* Ambient canvas — behind video */}
          <canvas
            ref={ambientCanvasRef}
            width={64} height={36}
            style={{
              display: isAmbientMode && urlType !== "youtube" ? "block" : "none",
              position: "absolute", inset: "-15%", width: "130%", height: "130%",
              filter: "blur(35px)", opacity: 0.85, pointerEvents: "none", zIndex: 0,
            }}
          />
          {/* Renderer: YouTube iframe / FTP-web (nothing) / native video */}
          {urlType === "youtube" && youtubeId ? (
            <iframe
              key={youtubeId}
              src={`https://www.youtube.com/embed/${youtubeId}?autoplay=1&rel=0&modestbranding=1`}
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: "none", zIndex: 1 }}
              allow="autoplay; fullscreen; picture-in-picture"
              allowFullScreen
            />
          ) : (urlType !== "ftp" && urlType !== "web") ? (
            <video
              ref={videoRef}
              style={{ ...getVideoStyle(), display: "block", position: "relative", zIndex: 1 }}
              autoPlay playsInline
              {...({ "webkit-playsinline": "", "x5-playsinline": "" } as any)}
            />
          ) : null}

          {/* Gesture overlay — not needed for YouTube (iframe has own controls) */}
          {urlType !== "youtube" && (
            <div
              style={{ position: "absolute", inset: 0, zIndex: 10 }}
              onClick={handleScreenTap}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            />
          )}

          {SkipFlashOverlay}
          {SeekHintOverlay}
          {FtpWebOverlay}
          {IframeEmbedOverlay}
          {/* Portrait mobile: buffering shown inside play button — no floating overlay */}
          {urlType !== "youtube" && AutoplayOverlay}
          {ErrorOverlay}

          {/* ── Controls overlay — always visible while playing, auto-hides on inactivity ──────────── */}
          {!isLocked && (
            <div
              style={{
                position: "absolute", bottom: 0, left: 0, right: 0, zIndex: 20,
                opacity: showControls ? 1 : 0,
                pointerEvents: showControls ? "auto" : "none",
                transition: "opacity 0.25s ease",
              }}
              onClick={e => e.stopPropagation()}
            >
              {/* Gradient scrim — stronger so controls always readable */}
              <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.55) 65%, transparent 100%)", pointerEvents: "none" }} />

              <div style={{ position: "relative", paddingLeft: safeSide, paddingRight: safeSide, paddingBottom: 10, paddingTop: 8, display: "flex", flexDirection: "column", gap: 8 }}>

                {/* Inline volume row */}
                {showVolumeSlider && (
                  <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 12px", borderRadius: 14, background: "rgba(0,0,0,0.5)", backdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.12)" }}
                    onPointerDown={e => e.stopPropagation()}
                    onTouchStart={e => e.stopPropagation()}
                  >
                    <button onClick={toggleMute} style={{ ...ctrlBtnDark(isMuted || volume === 0), width: 32, height: 32, flexShrink: 0 }} title="Mute">
                      {isMuted || volume === 0 ? <VolumeX style={{ width: 14, height: 14 }} /> : <Volume2 style={{ width: 14, height: 14 }} />}
                    </button>
                    <div style={{ flex: 1 }}>
                      <Slider
                        value={[isMuted ? 0 : volume]}
                        max={1} step={0.01}
                        className="cursor-pointer [&>span:first-child]:bg-white/20 [&_[role=slider]]:bg-primary [&_[role=slider]]:border-primary [&_[role=slider]]:w-4 [&_[role=slider]]:h-4"
                        onValueChange={vals => {
                          const v = vals[0];
                          setVolume(v); setIsMuted(v === 0);
                          if (videoRef.current) videoRef.current.volume = v;
                          keepVolumeSliderOpen();
                        }}
                      />
                    </div>
                    <span style={{ color: "rgba(255,255,255,0.7)", fontSize: 11, fontWeight: 700, minWidth: 32, textAlign: "right" }}>
                      {isMuted ? "0" : Math.round(volume * 100)}%
                    </span>
                  </div>
                )}

                {/* Seek bar */}
                {SeekBar}

                {/* Main controls row — 3 groups */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>

                  {/* LEFT: Volume */}
                  <button
                    className="ctrl-btn-press"
                    onClick={() => { showVolumeSlider ? setShowVolumeSlider(false) : openVolumeSlider(); }}
                    style={{ ...ctrlBtnDark(showVolumeSlider), transition: "all 0.15s" }} title="Volume"
                  >
                    {isMuted || volume === 0 ? <VolumeX style={{ width: 18, height: 18 }} /> : <Volume2 style={{ width: 18, height: 18 }} />}
                  </button>

                  {/* CENTER: Prev / Play(or Spinner) / Next — pill group */}
                  <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 8px", borderRadius: 999, background: "rgba(0,0,0,0.5)", border: "1px solid rgba(255,255,255,0.15)", backdropFilter: "blur(6px)" }}>
                    <button
                      className="ctrl-btn-press"
                      style={{ width: 32, height: 32, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: !prevItem ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.15)", color: !prevItem ? "rgba(255,255,255,0.2)" : "white", cursor: !prevItem ? "not-allowed" : "pointer", flexShrink: 0, transition: "all 0.15s" }}
                      disabled={!prevItem}
                      onClick={() => prevItem && goToItem(prevItem, playlist!.currentIndex - 1)}
                      title={prevItem?.name ?? "No previous"}
                    >
                      <SkipBack style={{ width: 14, height: 14 }} />
                    </button>
                    {/* Play/Pause button — shows spinner when buffering so controls stay unified */}
                    <button
                      className="ctrl-btn-press"
                      onClick={isBuffering && !error && !isAutoplayBlocked ? undefined : togglePlay}
                      style={{
                        width: 52, height: 52, borderRadius: "50%",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        background: "hsl(var(--primary))", color: "white",
                        cursor: isBuffering && !error && !isAutoplayBlocked ? "default" : "pointer",
                        border: "2px solid rgba(255,255,255,0.18)", flexShrink: 0, transition: "all 0.15s",
                        boxShadow: "0 0 18px rgba(225,29,72,0.55)",
                        animation: isBuffering && !error && !isAutoplayBlocked ? "none" : isLive ? "liveRing 2s ease-out infinite" : "none",
                      }}
                    >
                      {isBuffering && !error && !isAutoplayBlocked
                        ? <Loader2 style={{ width: 22, height: 22, animation: "spin 1s linear infinite" }} />
                        : isAutoplayBlocked || !isPlaying
                          ? <Play style={{ width: 22, height: 22, marginLeft: 2 }} />
                          : <Pause style={{ width: 22, height: 22 }} />}
                    </button>
                    <button
                      className="ctrl-btn-press"
                      style={{ width: 32, height: 32, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: !nextItem ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.15)", color: !nextItem ? "rgba(255,255,255,0.2)" : "white", cursor: !nextItem ? "not-allowed" : "pointer", flexShrink: 0, transition: "all 0.15s" }}
                      disabled={!nextItem}
                      onClick={() => nextItem && goToItem(nextItem, playlist!.currentIndex + 1)}
                      title={nextItem?.name ?? "No next"}
                    >
                      <SkipForward style={{ width: 14, height: 14 }} />
                    </button>
                  </div>

                  {/* RIGHT: Fullscreen */}
                  <button className="ctrl-btn-press" onClick={toggleFullscreen} style={{ ...ctrlBtnDark(), transition: "all 0.15s" }} title="Fullscreen">
                    <Maximize style={{ width: 18, height: 18 }} />
                  </button>

                </div>
              </div>
            </div>
          )}

          {/* Lock indicator on video */}
          {isLocked && (
            <div style={{ position: "absolute", bottom: 10, left: "50%", transform: "translateX(-50%)", display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", borderRadius: 999, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.15)", cursor: "pointer", zIndex: 110 }}
              onClick={toggleLock}>
              <Lock style={{ width: 12, height: 12, color: "hsl(var(--primary))" }} />
              <span style={{ color: "white", fontSize: 11, fontWeight: 600 }}>Locked — Tap to unlock</span>
            </div>
          )}
        </div>

        {/* ── Bottom panel: Channel list (live) OR VOD playlist (movie/episode) ── */}
        <div style={{
          flex: 1,
          background: "#111",
          display: "flex", flexDirection: "column",
          overflow: "hidden",
          borderTop: "1px solid rgba(255,255,255,0.07)",
        }}>

          {/* ── Series list panel (episode player OR series-sourced movie) ──── */}
          {isSeriesPanel && (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
              {/* ── Filter bar ─────────────────────────────────────────────── */}
              <div style={{
                paddingLeft: safeSide, paddingRight: safeSide,
                paddingTop: 10, paddingBottom: 10,
                background: "#0d0d0d",
                borderBottom: "1px solid rgba(255,255,255,0.06)",
                flexShrink: 0,
              }}>
                {/* Row 1: category dropdown + search + grid toggle */}
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {/* Category dropdown — custom dark */}
                  <div ref={srCatRef} style={{ position: "relative", flex: 1, minWidth: 0 }}>
                    <button
                      onClick={() => setSrCatOpen(p => !p)}
                      style={{
                        width: "100%", height: 38, borderRadius: 10,
                        border: srCatOpen ? "1px solid rgba(255,255,255,0.28)" : "1px solid rgba(255,255,255,0.12)",
                        background: srCatOpen ? "rgba(255,255,255,0.11)" : "rgba(255,255,255,0.07)",
                        color: srCategory ? "white" : "rgba(255,255,255,0.55)",
                        fontSize: 13, paddingLeft: 10, paddingRight: 28,
                        display: "flex", alignItems: "center", cursor: "pointer", outline: "none", textAlign: "left",
                      }}
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                        {srCategory ?? "All Series"}
                      </span>
                    </button>
                    <ChevronDown style={{
                      position: "absolute", right: 8, top: "50%",
                      transform: srCatOpen ? "translateY(-50%) rotate(180deg)" : "translateY(-50%)",
                      width: 14, height: 14, pointerEvents: "none",
                      color: "rgba(255,255,255,0.4)", transition: "transform 0.2s",
                    }} />
                    {srCatOpen && (
                      <div style={{
                        position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0,
                        background: "#1c1c1e", border: "1px solid rgba(255,255,255,0.12)",
                        borderRadius: 12, overflow: "hidden", overflowY: "auto",
                        maxHeight: 260, zIndex: 120, boxShadow: "0 8px 32px rgba(0,0,0,0.6)",
                      }}>
                        <button
                          onClick={() => { setSrCategory(undefined); setSrFavOnly(false); setSrCatOpen(false); }}
                          style={{
                            width: "100%", padding: "11px 14px", textAlign: "left",
                            background: !srCategory ? "rgba(225,29,72,0.18)" : "transparent",
                            color: !srCategory ? "#f43f5e" : "rgba(255,255,255,0.85)",
                            fontSize: 13, fontWeight: !srCategory ? 600 : 400,
                            border: "none", borderBottom: "1px solid rgba(255,255,255,0.06)", cursor: "pointer", display: "block",
                          }}
                        >All Series</button>
                        {(srCategories as any[])?.map((cat: any) => {
                          const active = srCategory === cat.name;
                          return (
                            <button key={cat.name}
                              onClick={() => { setSrCategory(cat.name); setSrFavOnly(false); setSrCatOpen(false); }}
                              style={{
                                width: "100%", padding: "11px 14px", textAlign: "left",
                                background: active ? "rgba(225,29,72,0.18)" : "transparent",
                                color: active ? "#f43f5e" : "rgba(255,255,255,0.85)",
                                fontSize: 13, fontWeight: active ? 600 : 400,
                                border: "none", borderBottom: "1px solid rgba(255,255,255,0.04)", cursor: "pointer", display: "block",
                              }}
                            >{cat.name || "Other"}</button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Favorites */}
                  <button
                    onClick={() => { setSrFavOnly(p => !p); setSrCategory(undefined); }}
                    style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: srFavOnly ? "hsl(var(--primary))" : "rgba(255,255,255,0.07)", color: srFavOnly ? "white" : "rgba(255,255,255,0.6)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
                    title="Favorites"
                  >
                    <Heart style={{ width: 15, height: 15, fill: srFavOnly ? "currentColor" : "none" }} />
                  </button>

                  {/* Search toggle */}
                  <button
                    onClick={() => { if (srSearchOpen) setSrSearch(""); setSrSearchOpen(p => !p); }}
                    style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: srSearchOpen ? "hsl(var(--primary))" : "rgba(255,255,255,0.07)", color: srSearchOpen ? "white" : "rgba(255,255,255,0.6)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
                    title="Search"
                  >
                    {srSearchOpen ? <X style={{ width: 15, height: 15 }} /> : <Search style={{ width: 15, height: 15 }} />}
                  </button>

                  {/* List / Grid toggle */}
                  <button
                    onClick={() => setSrView(v => v === "grid" ? "list" : "grid")}
                    style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.07)", color: "rgba(255,255,255,0.6)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
                    title={srView === "grid" ? "List view" : "Grid view"}
                  >
                    {srView === "grid" ? <List style={{ width: 15, height: 15 }} /> : <LayoutGrid style={{ width: 15, height: 15 }} />}
                  </button>
                </div>

                {/* Row 2: search input */}
                {srSearchOpen && (
                  <div style={{ position: "relative", marginTop: 8 }}>
                    <Search style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", width: 14, height: 14, color: "rgba(255,255,255,0.35)", pointerEvents: "none" }} />
                    <Input
                      placeholder="Search series…"
                      value={srSearch}
                      onChange={(e) => setSrSearch(e.target.value)}
                      autoFocus
                      style={{ width: "100%", height: 38, paddingLeft: 34, paddingRight: 12, borderRadius: 10, fontSize: 13, background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)", color: "white" }}
                    />
                  </div>
                )}
              </div>

              {/* ── Scrollable list / grid ──────────────────────────────────── */}
              <div
                ref={seriesListRef}
                style={{
                  flex: 1, overflowY: "auto", paddingBottom: safeBottom,
                  ...(srView === "grid" ? {
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(90px, 1fr))",
                    gap: 8,
                    padding: `8px ${safeSide}px ${safeBottom}px`,
                    alignContent: "start",
                  } : {}),
                }}
              >
                {allSeriesList.map((s: any) => {
                  // Direct series play: match by currentChannelId (updates when prev/next navigates)
                  // Episode play: current title starts with "<seriesName> -" or equals series name
                  const isCurrent =
                    (type === "movie" && fromPage === "/series" && s.id === currentChannelId) ||
                    (type === "episode" && (currentTitle.startsWith(s.name + " -") || currentTitle === s.name));
                  const initial = s.name.charAt(0).toUpperCase();
                  const onClick = () => navigate("/series");

                  /* ── Grid card ─────────────────────────────────────────── */
                  if (srView === "grid") {
                    return (
                      <div
                        key={s.id}
                        data-sr-current={isCurrent ? "true" : undefined}
                        onClick={onClick}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => e.key === "Enter" && onClick()}
                        style={{
                          position: "relative",
                          display: "flex", flexDirection: "column", alignItems: "center",
                          gap: 6, padding: "10px 6px",
                          background: isCurrent ? "rgba(225,29,72,0.15)" : "rgba(255,255,255,0.04)",
                          border: isCurrent ? "1.5px solid hsl(var(--primary))" : "1.5px solid transparent",
                          borderRadius: 12, cursor: "pointer", width: "100%",
                          transition: "background 0.15s", outline: "none",
                        }}
                      >
                        {/* Favorite button — top-right corner */}
                        <button
                          onClick={(e) => toggleSeriesFav(e, s)}
                          style={{
                            position: "absolute", top: 5, right: 5,
                            width: 20, height: 20, borderRadius: "50%",
                            background: s.isFavorite ? "rgba(225,29,72,0.35)" : "rgba(0,0,0,0.45)",
                            border: s.isFavorite ? "1px solid rgba(225,29,72,0.6)" : "1px solid rgba(255,255,255,0.15)",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            cursor: "pointer", padding: 0, zIndex: 2,
                          }}
                          title={s.isFavorite ? "Remove from favorites" : "Add to favorites"}
                        >
                          <Heart style={{ width: 9, height: 9, color: s.isFavorite ? "#f43f5e" : "rgba(255,255,255,0.5)", fill: s.isFavorite ? "#f43f5e" : "none" }} />
                        </button>

                        {/* Poster / avatar */}
                        <div style={{
                          width: 52, height: 52, borderRadius: 10,
                          background: isCurrent ? "hsl(var(--primary))" : nameToColor(s.name),
                          display: "flex", alignItems: "center", justifyContent: "center",
                          fontSize: 20, fontWeight: 700, color: "white",
                          overflow: "hidden", flexShrink: 0,
                        }}>
                          {s.posterUrl ? <img src={s.posterUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : initial}
                        </div>
                        <span style={{ fontSize: 10, textAlign: "center", color: isCurrent ? "white" : "rgba(255,255,255,0.7)", fontWeight: isCurrent ? 700 : 400, lineHeight: 1.2, maxWidth: "100%", overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
                          {s.name}
                        </span>
                        {isCurrent && (
                          <span style={{ fontSize: 8, fontWeight: 700, letterSpacing: 0.8, padding: "1px 5px", borderRadius: 999, background: "hsl(var(--primary))", color: "white" }}>NOW</span>
                        )}
                      </div>
                    );
                  }

                  /* ── List row ──────────────────────────────────────────── */
                  return (
                    <div
                      key={s.id}
                      data-sr-current={isCurrent ? "true" : undefined}
                      onClick={onClick}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && onClick()}
                      style={{
                        width: "100%", display: "flex", alignItems: "center", gap: 10,
                        padding: "8px 12px",
                        background: isCurrent ? "rgba(225,29,72,0.12)" : "transparent",
                        borderLeft: isCurrent ? "3px solid hsl(var(--primary))" : "3px solid transparent",
                        borderBottom: "1px solid rgba(255,255,255,0.04)",
                        color: isCurrent ? "white" : "rgba(255,255,255,0.6)",
                        cursor: "pointer", textAlign: "left",
                        transition: "background 0.15s", outline: "none",
                      }}
                    >
                      {/* Poster / avatar */}
                      <div style={{
                        width: 34, height: 34, borderRadius: 8, flexShrink: 0,
                        background: isCurrent ? "hsl(var(--primary))" : nameToColor(s.name),
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 13, fontWeight: 700,
                        color: "white",
                        overflow: "hidden",
                      }}>
                        {s.posterUrl
                          ? <img src={s.posterUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                          : isCurrent
                            ? <Play style={{ width: 14, height: 14, marginLeft: 2 }} />
                            : initial}
                      </div>
                      {/* Name + category */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          fontSize: 13, fontWeight: isCurrent ? 700 : 400,
                          overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis",
                          color: isCurrent ? "white" : "rgba(255,255,255,0.8)",
                        }}>
                          {s.name}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 8, fontWeight: 700, color: "#f87171", letterSpacing: 0.6, flexShrink: 0 }}>
                            <Radio style={{ width: 7, height: 7 }} /> SERIES
                          </span>
                          {s.category && (
                            <span style={{ fontSize: 9, color: "rgba(255,255,255,0.38)", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
                              {s.category}
                            </span>
                          )}
                        </div>
                      </div>
                      {/* NOW badge */}
                      {isCurrent && (
                        <span style={{ fontSize: 8, fontWeight: 700, letterSpacing: 0.8, padding: "2px 6px", borderRadius: 999, background: "hsl(var(--primary))", color: "white", flexShrink: 0 }}>
                          NOW
                        </span>
                      )}

                      {/* Favorite button */}
                      <button
                        onClick={(e) => toggleSeriesFav(e, s)}
                        style={{
                          flexShrink: 0, width: 26, height: 26, borderRadius: "50%",
                          background: s.isFavorite ? "rgba(225,29,72,0.25)" : "rgba(255,255,255,0.06)",
                          border: s.isFavorite ? "1px solid rgba(225,29,72,0.5)" : "1px solid rgba(255,255,255,0.1)",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          cursor: "pointer", padding: 0, transition: "all 0.2s",
                        }}
                        title={s.isFavorite ? "Remove from favorites" : "Add to favorites"}
                      >
                        <Heart style={{ width: 11, height: 11, color: s.isFavorite ? "#f43f5e" : "rgba(255,255,255,0.4)", fill: s.isFavorite ? "#f43f5e" : "none" }} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Movies list panel (movie player — not from series) ───────────── */}
          {type === "movie" && fromPage !== "/series" && (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
              {/* ── Filter bar (mirrors channel panel) ──────────────────────── */}
              <div style={{
                paddingLeft: safeSide, paddingRight: safeSide,
                paddingTop: 10, paddingBottom: 10,
                background: "#0d0d0d",
                borderBottom: "1px solid rgba(255,255,255,0.06)",
                flexShrink: 0,
              }}>
                {/* Row 1: category dropdown + icons */}
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {/* Category dropdown — custom dark */}
                  <div ref={mvCatRef} style={{ position: "relative", flex: 1, minWidth: 0 }}>
                    {/* Trigger button */}
                    <button
                      onClick={() => setMvCatOpen(p => !p)}
                      style={{
                        width: "100%", height: 38, borderRadius: 10,
                        border: mvCatOpen ? "1px solid rgba(255,255,255,0.28)" : "1px solid rgba(255,255,255,0.12)",
                        background: mvCatOpen ? "rgba(255,255,255,0.11)" : "rgba(255,255,255,0.07)",
                        color: mvCategory ? "white" : "rgba(255,255,255,0.55)",
                        fontSize: 13, paddingLeft: 10, paddingRight: 28,
                        display: "flex", alignItems: "center", cursor: "pointer",
                        outline: "none", textAlign: "left",
                      }}
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                        {mvCategory ?? "All Movies"}
                      </span>
                    </button>
                    <ChevronDown style={{
                      position: "absolute", right: 8, top: "50%",
                      transform: mvCatOpen ? "translateY(-50%) rotate(180deg)" : "translateY(-50%)",
                      width: 14, height: 14, pointerEvents: "none",
                      color: "rgba(255,255,255,0.4)", transition: "transform 0.2s",
                    }} />
                    {/* Dropdown list */}
                    {mvCatOpen && (
                      <div style={{
                        position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0,
                        background: "#1c1c1e", border: "1px solid rgba(255,255,255,0.12)",
                        borderRadius: 12, overflow: "hidden", overflowY: "auto",
                        maxHeight: 260, zIndex: 120,
                        boxShadow: "0 8px 32px rgba(0,0,0,0.6)",
                      }}>
                        <button
                          onClick={() => { setMvCategory(undefined); setMvFavOnly(false); setMvCatOpen(false); }}
                          style={{
                            width: "100%", padding: "11px 14px", textAlign: "left",
                            background: !mvCategory ? "rgba(225,29,72,0.18)" : "transparent",
                            color: !mvCategory ? "#f43f5e" : "rgba(255,255,255,0.85)",
                            fontSize: 13, fontWeight: !mvCategory ? 600 : 400,
                            border: "none", borderBottom: "1px solid rgba(255,255,255,0.06)",
                            cursor: "pointer", display: "block",
                          }}
                        >All Movies</button>
                        {(mvCategories as any[])?.map((cat: any) => {
                          const active = mvCategory === cat.name;
                          return (
                            <button
                              key={cat.name}
                              onClick={() => { setMvCategory(cat.name); setMvFavOnly(false); setMvCatOpen(false); }}
                              style={{
                                width: "100%", padding: "11px 14px", textAlign: "left",
                                background: active ? "rgba(225,29,72,0.18)" : "transparent",
                                color: active ? "#f43f5e" : "rgba(255,255,255,0.85)",
                                fontSize: 13, fontWeight: active ? 600 : 400,
                                border: "none", borderBottom: "1px solid rgba(255,255,255,0.04)",
                                cursor: "pointer", display: "block",
                              }}
                            >{cat.name || "Other"}</button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Favorites */}
                  <button
                    onClick={() => { setMvFavOnly(p => !p); setMvCategory(undefined); }}
                    style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: mvFavOnly ? "hsl(var(--primary))" : "rgba(255,255,255,0.07)", color: mvFavOnly ? "white" : "rgba(255,255,255,0.6)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
                    title="Favorites"
                  >
                    <Heart style={{ width: 15, height: 15, fill: mvFavOnly ? "currentColor" : "none" }} />
                  </button>

                  {/* Search toggle */}
                  <button
                    onClick={() => { if (mvSearchOpen) setMvSearch(""); setMvSearchOpen(p => !p); }}
                    style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: mvSearchOpen ? "hsl(var(--primary))" : "rgba(255,255,255,0.07)", color: mvSearchOpen ? "white" : "rgba(255,255,255,0.6)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
                    title="Search"
                  >
                    {mvSearchOpen ? <X style={{ width: 15, height: 15 }} /> : <Search style={{ width: 15, height: 15 }} />}
                  </button>

                  {/* List / Grid toggle */}
                  <button
                    onClick={() => setMvView(v => v === "grid" ? "list" : "grid")}
                    style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.07)", color: "rgba(255,255,255,0.6)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
                    title={mvView === "grid" ? "List view" : "Grid view"}
                  >
                    {mvView === "grid" ? <List style={{ width: 15, height: 15 }} /> : <LayoutGrid style={{ width: 15, height: 15 }} />}
                  </button>
                </div>

                {/* Row 2: search input (if open) */}
                {mvSearchOpen && (
                  <div style={{ position: "relative", marginTop: 8 }}>
                    <Search style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", width: 14, height: 14, color: "rgba(255,255,255,0.35)", pointerEvents: "none" }} />
                    <Input
                      placeholder="Search movies…"
                      value={mvSearch}
                      onChange={(e) => setMvSearch(e.target.value)}
                      autoFocus
                      style={{ width: "100%", height: 38, paddingLeft: 34, paddingRight: 12, borderRadius: 10, fontSize: 13, background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)", color: "white" }}
                    />
                  </div>
                )}
              </div>

              {/* ── Scrollable list / grid ──────────────────────────────────── */}
              <div
                ref={movieListRef}
                style={{
                  flex: 1, overflowY: "auto", paddingBottom: safeBottom,
                  ...(mvView === "grid" ? {
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(90px, 1fr))",
                    gap: 8,
                    padding: `8px ${safeSide}px ${safeBottom}px`,
                    alignContent: "start",
                  } : {}),
                }}
              >
                {filteredMoviesList.map((m: any) => {
                  const isCurrent = m.id != null && m.id === currentChannelId;
                  const initial = m.name.charAt(0).toUpperCase();
                  const playMovie = () => {
                    if (isCurrent || !m.streamUrl) return;
                    checkLock(m.accountId, () => {
                      const idx = allMoviesList.findIndex((x: any) => x.id === m.id);
                      const newPlaylist = {
                        items: allMoviesList.map((x: any) => ({ id: x.id, name: x.name, streamUrl: x.streamUrl, type: "movie", accountId: x.accountId })),
                        currentIndex: idx >= 0 ? idx : 0,
                      };
                      // Set resume position BEFORE updating URL so HLS effect picks it up
                      pendingResumeRef.current = m.progressSeconds ?? 0;
                      setPlaylist(newPlaylist);
                      sessionStorage.setItem("vodPlaylist", JSON.stringify(newPlaylist));
                      setCurrentUrl(m.streamUrl);
                      setCurrentTitle(m.name);
                      setCurrentChannelId(m.id);
                      // Clear all filters → full playlist view so auto-scroll works
                      setMvFavOnly(false);
                      setMvCategory(undefined);
                      setMvSearch("");
                      setMvDebSearch("");
                      setMvSearchOpen(false);
                    });
                  };

                  /* ── Grid card ─────────────────────────────────────────── */
                  if (mvView === "grid") {
                    return (
                      <div
                        key={m.id}
                        data-mv-current={isCurrent ? "true" : undefined}
                        onClick={playMovie}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => e.key === "Enter" && playMovie()}
                        style={{
                          position: "relative",
                          display: "flex", flexDirection: "column", alignItems: "center",
                          gap: 6, padding: "10px 6px",
                          background: isCurrent ? "rgba(225,29,72,0.15)" : "rgba(255,255,255,0.04)",
                          border: isCurrent ? "1.5px solid hsl(var(--primary))" : "1.5px solid transparent",
                          borderRadius: 12, cursor: isCurrent ? "default" : "pointer", width: "100%",
                          transition: "background 0.15s", outline: "none",
                        }}
                      >
                        {/* Favorite button — top-right corner */}
                        <button
                          onClick={(e) => toggleMovieFav(e, m)}
                          style={{
                            position: "absolute", top: 5, right: 5,
                            width: 20, height: 20, borderRadius: "50%",
                            background: m.isFavorite ? "rgba(225,29,72,0.35)" : "rgba(0,0,0,0.45)",
                            border: m.isFavorite ? "1px solid rgba(225,29,72,0.6)" : "1px solid rgba(255,255,255,0.15)",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            cursor: "pointer", padding: 0, zIndex: 2,
                          }}
                          title={m.isFavorite ? "Remove from favorites" : "Add to favorites"}
                        >
                          <Heart style={{ width: 9, height: 9, color: m.isFavorite ? "#f43f5e" : "rgba(255,255,255,0.5)", fill: m.isFavorite ? "#f43f5e" : "none" }} />
                        </button>

                        {/* Poster / avatar */}
                        <div style={{
                          width: 52, height: 52, borderRadius: 10,
                          background: isCurrent ? "hsl(var(--primary))" : "rgba(255,255,255,0.08)",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          fontSize: 16, fontWeight: 700,
                          color: isCurrent ? "white" : "rgba(255,255,255,0.5)",
                          overflow: "hidden", flexShrink: 0,
                        }}>
                          {m.posterUrl
                            ? <img src={m.posterUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                            : isCurrent
                              ? isBuffering && !error
                                ? <Loader2 style={{ width: 14, height: 14, animation: "spin 1s linear infinite" }} />
                                : <Play style={{ width: 18, height: 18, marginLeft: 2 }} />
                              : initial}
                        </div>
                        {/* Name */}
                        <span style={{ fontSize: 10, textAlign: "center", color: isCurrent ? "white" : "rgba(255,255,255,0.7)", fontWeight: isCurrent ? 700 : 400, lineHeight: 1.2, maxWidth: "100%", overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
                          {m.name}
                        </span>
                        {isCurrent && (
                          <span style={{ fontSize: 8, fontWeight: 700, letterSpacing: 0.8, padding: "1px 5px", borderRadius: 999, background: "hsl(var(--primary))", color: "white" }}>NOW</span>
                        )}
                      </div>
                    );
                  }

                  /* ── List row ──────────────────────────────────────────── */
                  return (
                    <div
                      key={m.id}
                      data-mv-current={isCurrent ? "true" : undefined}
                      onClick={playMovie}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && playMovie()}
                      style={{
                        width: "100%", display: "flex", alignItems: "center", gap: 10,
                        padding: "8px 12px",
                        background: isCurrent ? "rgba(225,29,72,0.12)" : "transparent",
                        borderLeft: isCurrent ? "3px solid hsl(var(--primary))" : "3px solid transparent",
                        borderBottom: "1px solid rgba(255,255,255,0.04)",
                        cursor: isCurrent ? "default" : "pointer",
                        transition: "background 0.15s", outline: "none",
                      }}
                    >
                      {/* Avatar / poster */}
                      <div style={{
                        width: 34, height: 34, borderRadius: 8, flexShrink: 0,
                        background: isCurrent ? "hsl(var(--primary))" : "rgba(255,255,255,0.08)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 13, fontWeight: 700,
                        color: isCurrent ? "white" : "rgba(255,255,255,0.5)",
                        overflow: "hidden",
                      }}>
                        {m.posterUrl
                          ? <img src={m.posterUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                          : isCurrent
                            ? isBuffering && !error
                              ? <Loader2 style={{ width: 14, height: 14, animation: "spin 1s linear infinite" }} />
                              : <Play style={{ width: 14, height: 14, marginLeft: 2 }} />
                            : initial}
                      </div>
                      {/* Name + category */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          fontSize: 13, fontWeight: isCurrent ? 700 : 400,
                          overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis",
                          color: isCurrent ? "white" : "rgba(255,255,255,0.8)",
                        }}>
                          {m.name}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                          {isCurrent && (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 8, fontWeight: 700, color: "hsl(var(--primary))", letterSpacing: 0.6, flexShrink: 0 }}>
                              NOW PLAYING
                            </span>
                          )}
                          {!isCurrent && m.category && (
                            <span style={{ fontSize: 9, color: "rgba(255,255,255,0.38)", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
                              {m.category}
                            </span>
                          )}
                        </div>
                      </div>
                      {/* NOW badge */}
                      {isCurrent && (
                        <span style={{ fontSize: 8, fontWeight: 700, letterSpacing: 0.8, padding: "2px 6px", borderRadius: 999, background: "hsl(var(--primary))", color: "white", flexShrink: 0 }}>
                          NOW
                        </span>
                      )}
                      {/* Favorite button */}
                      <button
                        onClick={(e) => toggleMovieFav(e, m)}
                        style={{
                          flexShrink: 0, width: 26, height: 26, borderRadius: "50%",
                          background: m.isFavorite ? "rgba(225,29,72,0.25)" : "rgba(255,255,255,0.06)",
                          border: m.isFavorite ? "1px solid rgba(225,29,72,0.5)" : "1px solid rgba(255,255,255,0.1)",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          cursor: "pointer", padding: 0, transition: "all 0.2s",
                        }}
                        title={m.isFavorite ? "Remove from favorites" : "Add to favorites"}
                      >
                        <Heart style={{ width: 11, height: 11, color: m.isFavorite ? "#f43f5e" : "rgba(255,255,255,0.4)", fill: m.isFavorite ? "#f43f5e" : "none" }} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Channel list — full API data with infinite scroll ──────────── */}
          {type === "channel" && (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
              {/* ── Filter bar (like live page) ──────────────────────────── */}
              <div style={{
                paddingLeft: safeSide, paddingRight: safeSide,
                paddingTop: 10, paddingBottom: 10,
                background: "#0d0d0d",
                borderBottom: "1px solid rgba(255,255,255,0.06)",
                flexShrink: 0,
              }}>
                {/* Row 1: category dropdown + icons */}
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {/* Category dropdown — custom dark */}
                  <div ref={chCatRef} style={{ position: "relative", flex: 1, minWidth: 0 }}>
                    <button
                      onClick={() => setChCatOpen(p => !p)}
                      style={{
                        width: "100%", height: 38, borderRadius: 10,
                        border: chCatOpen ? "1px solid rgba(255,255,255,0.28)" : "1px solid rgba(255,255,255,0.12)",
                        background: chCatOpen ? "rgba(255,255,255,0.11)" : "rgba(255,255,255,0.07)",
                        color: chCategory ? "white" : "rgba(255,255,255,0.55)",
                        fontSize: 13, paddingLeft: 10, paddingRight: 28,
                        display: "flex", alignItems: "center", cursor: "pointer", outline: "none", textAlign: "left",
                      }}
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                        {chCategory ?? "All Channels"}
                      </span>
                    </button>
                    <ChevronDown style={{
                      position: "absolute", right: 8, top: "50%",
                      transform: chCatOpen ? "translateY(-50%) rotate(180deg)" : "translateY(-50%)",
                      width: 14, height: 14, pointerEvents: "none",
                      color: "rgba(255,255,255,0.4)", transition: "transform 0.2s",
                    }} />
                    {chCatOpen && (
                      <div style={{
                        position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0,
                        background: "#1c1c1e", border: "1px solid rgba(255,255,255,0.12)",
                        borderRadius: 12, overflow: "hidden", overflowY: "auto",
                        maxHeight: 260, zIndex: 120, boxShadow: "0 8px 32px rgba(0,0,0,0.6)",
                      }}>
                        <button
                          onClick={() => { setChCategory(undefined); setChFavOnly(false); setChCatOpen(false); }}
                          style={{
                            width: "100%", padding: "11px 14px", textAlign: "left",
                            background: !chCategory ? "rgba(225,29,72,0.18)" : "transparent",
                            color: !chCategory ? "#f43f5e" : "rgba(255,255,255,0.85)",
                            fontSize: 13, fontWeight: !chCategory ? 600 : 400,
                            border: "none", borderBottom: "1px solid rgba(255,255,255,0.06)", cursor: "pointer", display: "block",
                          }}
                        >All Channels</button>
                        {(chCategories as any[])?.map((cat: any) => {
                          const active = chCategory === cat.name;
                          return (
                            <button key={cat.name}
                              onClick={() => { setChCategory(cat.name); setChFavOnly(false); setChCatOpen(false); }}
                              style={{
                                width: "100%", padding: "11px 14px", textAlign: "left",
                                background: active ? "rgba(225,29,72,0.18)" : "transparent",
                                color: active ? "#f43f5e" : "rgba(255,255,255,0.85)",
                                fontSize: 13, fontWeight: active ? 600 : 400,
                                border: "none", borderBottom: "1px solid rgba(255,255,255,0.04)", cursor: "pointer", display: "block",
                              }}
                            >{cat.name || "Other"}</button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Favorites */}
                  <button
                    onClick={() => { setChFavOnly(p => !p); setChCategory(undefined); }}
                    style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: chFavOnly ? "hsl(var(--primary))" : "rgba(255,255,255,0.07)", color: chFavOnly ? "white" : "rgba(255,255,255,0.6)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
                    title="Favorites"
                  >
                    <Heart style={{ width: 15, height: 15, fill: chFavOnly ? "currentColor" : "none" }} />
                  </button>

                  {/* Search toggle */}
                  <button
                    onClick={() => { if (chSearchOpen) setChSearch(""); setChSearchOpen(p => !p); }}
                    style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: chSearchOpen ? "hsl(var(--primary))" : "rgba(255,255,255,0.07)", color: chSearchOpen ? "white" : "rgba(255,255,255,0.6)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
                    title="Search"
                  >
                    {chSearchOpen ? <X style={{ width: 15, height: 15 }} /> : <Search style={{ width: 15, height: 15 }} />}
                  </button>

                  {/* List / Grid toggle */}
                  <button
                    onClick={() => setChView(v => v === "grid" ? "list" : "grid")}
                    style={{ width: 38, height: 38, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.07)", color: "rgba(255,255,255,0.6)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
                    title={chView === "grid" ? "List view" : "Grid view"}
                  >
                    {chView === "grid" ? <List style={{ width: 15, height: 15 }} /> : <LayoutGrid style={{ width: 15, height: 15 }} />}
                  </button>
                </div>

                {/* Row 2: search input (if open) */}
                {chSearchOpen && (
                  <div style={{ position: "relative", marginTop: 8 }}>
                    <Search style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", width: 14, height: 14, color: "rgba(255,255,255,0.35)", pointerEvents: "none" }} />
                    <Input
                      placeholder="Search channels…"
                      value={chSearch}
                      onChange={(e) => setChSearch(e.target.value)}
                      autoFocus
                      style={{ width: "100%", height: 38, paddingLeft: 34, paddingRight: 12, borderRadius: 10, fontSize: 13, background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)", color: "white" }}
                    />
                  </div>
                )}
              </div>

              {/* Scrollable list / grid */}
              <div
                ref={channelListRef}
                style={{
                  flex: 1, overflowY: "auto", paddingBottom: safeBottom,
                  ...(chView === "grid" ? {
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(90px, 1fr))",
                    gap: 8,
                    padding: `8px ${safeSide}px ${safeBottom}px`,
                    alignContent: "start",
                  } : {}),
                }}
              >
                {allChannels.map((ch: any, index: number) => {
                  const isCurrent = ch.streamUrl === currentUrl;
                  const initial = ch.name.charAt(0).toUpperCase();
                  const onClick = () => switchChannel({ id: ch.id, name: ch.name, streamUrl: ch.streamUrl, accountId: ch.accountId });

                  /* ── Grid card ─────────────────────────────────────────── */
                  if (chView === "grid") {
                    return (
                      <div
                        key={ch.id}
                        data-ch-current={isCurrent ? "true" : undefined}
                        onClick={onClick}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => e.key === "Enter" && onClick()}
                        style={{
                          position: "relative",
                          display: "flex", flexDirection: "column", alignItems: "center",
                          gap: 6, padding: "10px 6px",
                          background: isCurrent ? "rgba(225,29,72,0.15)" : "rgba(255,255,255,0.04)",
                          border: isCurrent ? "1.5px solid hsl(var(--primary))" : "1.5px solid transparent",
                          borderRadius: 12, cursor: "pointer", width: "100%",
                          transition: "background 0.15s", outline: "none",
                        }}
                      >
                        {/* Favorite button — top-right corner */}
                        <button
                          onClick={(e) => toggleChannelFav(e, ch)}
                          style={{
                            position: "absolute", top: 5, right: 5,
                            width: 20, height: 20, borderRadius: "50%",
                            background: ch.isFavorite ? "rgba(225,29,72,0.35)" : "rgba(0,0,0,0.45)",
                            border: ch.isFavorite ? "1px solid rgba(225,29,72,0.6)" : "1px solid rgba(255,255,255,0.15)",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            cursor: "pointer", padding: 0, zIndex: 2,
                          }}
                          title={ch.isFavorite ? "Remove from favorites" : "Add to favorites"}
                        >
                          <Heart style={{ width: 9, height: 9, color: ch.isFavorite ? "#f43f5e" : "rgba(255,255,255,0.5)", fill: ch.isFavorite ? "#f43f5e" : "none" }} />
                        </button>

                        {/* Logo / avatar */}
                        <div style={{
                          width: 48, height: 48, borderRadius: 10, flexShrink: 0,
                          background: isCurrent ? "hsl(var(--primary))" : "rgba(255,255,255,0.08)",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          fontSize: 16, fontWeight: 700,
                          color: isCurrent ? "white" : "rgba(255,255,255,0.5)",
                          overflow: "hidden",
                        }}>
                          {ch.logoUrl
                            ? <img src={ch.logoUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                            : isCurrent
                              ? <Play style={{ width: 18, height: 18, marginLeft: 2 }} />
                              : initial}
                        </div>
                        {/* Name */}
                        <div style={{
                          fontSize: 10, fontWeight: isCurrent ? 700 : 400, textAlign: "center",
                          overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          color: isCurrent ? "white" : "rgba(255,255,255,0.7)",
                          lineHeight: 1.3, width: "100%",
                        }}>
                          {ch.name}
                        </div>
                        {isCurrent && (
                          <span style={{ fontSize: 8, fontWeight: 700, letterSpacing: 0.8, padding: "1px 5px", borderRadius: 999, background: "hsl(var(--primary))", color: "white" }}>
                            NOW
                          </span>
                        )}
                      </div>
                    );
                  }

                  /* ── List row ──────────────────────────────────────────── */
                  return (
                    <div
                      key={ch.id}
                      data-ch-current={isCurrent ? "true" : undefined}
                      onClick={onClick}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && onClick()}
                      style={{
                        width: "100%", display: "flex", alignItems: "center", gap: 10,
                        padding: "8px 12px",
                        background: isCurrent ? "rgba(225,29,72,0.12)" : "transparent",
                        borderLeft: isCurrent ? "3px solid hsl(var(--primary))" : "3px solid transparent",
                        borderBottom: "1px solid rgba(255,255,255,0.04)",
                        color: isCurrent ? "white" : "rgba(255,255,255,0.6)",
                        cursor: "pointer", textAlign: "left",
                        transition: "background 0.15s", outline: "none",
                      }}
                    >
                      {/* Logo */}
                      <div style={{
                        width: 34, height: 34, borderRadius: 8, flexShrink: 0,
                        background: isCurrent ? "hsl(var(--primary))" : "rgba(255,255,255,0.08)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 13, fontWeight: 700,
                        color: isCurrent ? "white" : "rgba(255,255,255,0.5)",
                        overflow: "hidden",
                      }}>
                        {ch.logoUrl
                          ? <img src={ch.logoUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                          : isCurrent
                            ? <Play style={{ width: 14, height: 14, marginLeft: 2 }} />
                            : initial}
                      </div>

                      {/* Name + EPG */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          fontSize: 13, fontWeight: isCurrent ? 700 : 400,
                          overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis",
                          color: isCurrent ? "white" : "rgba(255,255,255,0.8)",
                        }}>
                          {ch.name}
                        </div>
                        {/* EPG info */}
                        <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 8, fontWeight: 700, color: "#f87171", letterSpacing: 0.6, flexShrink: 0 }}>
                            <Radio style={{ width: 7, height: 7 }} /> LIVE
                          </span>
                          <span style={{ fontSize: 9, color: "rgba(255,255,255,0.38)", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
                            {getEpgProgram(ch.name, 0)} · {getTimeSlot(0)}
                          </span>
                        </div>
                      </div>

                      {/* NOW badge */}
                      {isCurrent && (
                        <span style={{ fontSize: 8, fontWeight: 700, letterSpacing: 0.8, padding: "2px 6px", borderRadius: 999, background: "hsl(var(--primary))", color: "white", flexShrink: 0 }}>
                          NOW
                        </span>
                      )}

                      {/* Favorite button */}
                      <button
                        onClick={(e) => toggleChannelFav(e, ch)}
                        style={{
                          flexShrink: 0, width: 26, height: 26, borderRadius: "50%",
                          background: ch.isFavorite ? "rgba(225,29,72,0.25)" : "rgba(255,255,255,0.06)",
                          border: ch.isFavorite ? "1px solid rgba(225,29,72,0.5)" : "1px solid rgba(255,255,255,0.1)",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          cursor: "pointer", padding: 0, transition: "all 0.2s",
                        }}
                        title={ch.isFavorite ? "Remove from favorites" : "Add to favorites"}
                      >
                        <Heart style={{ width: 11, height: 11, color: ch.isFavorite ? "#f43f5e" : "rgba(255,255,255,0.4)", fill: ch.isFavorite ? "#f43f5e" : "none" }} />
                      </button>
                    </div>
                  );
                })}

                {/* Sentinel — triggers next page load */}
                <div ref={chSentinelRef} style={{ height: 1 }} />

                {/* Loading more indicator */}
                {chFetching && (
                  <div style={{ display: "flex", justifyContent: "center", padding: "14px 0" }}>
                    <Loader2 style={{ width: 20, height: 20, color: "hsl(var(--primary))", animation: "spin 1s linear infinite" }} />
                  </div>
                )}

                {/* All loaded */}
                {!chHasNext && allChannels.length > 0 && (
                  <div style={{ textAlign: "center", padding: "12px 0", color: "rgba(255,255,255,0.2)", fontSize: 11 }}>
                    All {chTotal.toLocaleString()} channels loaded
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Landscape hint */}
        {showLandscapeHint && (
          <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", display: "flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 999, background: "rgba(0,0,0,0.8)", backdropFilter: "blur(10px)", border: "1px solid rgba(255,255,255,0.15)", zIndex: 200, pointerEvents: "none", animation: "fadeIn 0.3s ease", whiteSpace: "nowrap" }}>
            <span style={{ fontSize: 18 }}>📱</span>
            <span style={{ color: "white", fontSize: 13, fontWeight: 600 }}>Tap <Maximize style={{ width: 12, height: 12, display: "inline", verticalAlign: "middle" }} /> for fullscreen</span>
          </div>
        )}

        {/* Locked touch-blocker */}
        {isLocked && <div style={{ position: "absolute", inset: 0, zIndex: 105 }} onClick={e => e.stopPropagation()} />}

        {SettingsSheet}
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // LANDSCAPE / DESKTOP / FULLSCREEN — full immersive overlay layout
  // ══════════════════════════════════════════════════════════════════════════
  const showNavLabel = isLive && !isMobile;
  const navBtnLandscape = (disabled: boolean, showName = false): React.CSSProperties => ({
    display: "flex", alignItems: "center", gap: showName ? 8 : 0,
    padding: showName ? "6px 14px 6px 8px" : "0",
    borderRadius: showName ? 999 : "50%",
    width: showName ? "auto" : btnSize, height: showName ? "auto" : btnSize, minHeight: btnSize,
    background: disabled ? "rgba(0,0,0,0.25)" : "rgba(0,0,0,0.55)",
    backdropFilter: "blur(10px)",
    border: "1px solid rgba(255,255,255,0.15)",
    color: disabled ? "rgba(255,255,255,0.3)" : "white",
    cursor: disabled ? "not-allowed" : "pointer",
    transition: "all 0.2s", flexShrink: 0, maxWidth: 180, justifyContent: "center",
  });

  return (
    <div
      ref={containerRef}
      style={{ position: "fixed", inset: 0, background: "#000", zIndex: 100, display: "flex", flexDirection: "column", userSelect: "none", overflow: "hidden" }}
      onMouseMove={resetControlsTimer}
      onMouseLeave={() => isPlayingRef.current && !isLocked && setShowControls(false)}
    >
      <style>{styles}</style>
      {LockDialog}

      {/* Ambient canvas — landscape, behind video */}
      <canvas
        ref={isAmbientMode && !(isMobile && isPortrait) && urlType !== "youtube" ? ambientCanvasRef : undefined}
        width={64} height={36}
        style={{
          display: isAmbientMode && urlType !== "youtube" ? "block" : "none",
          position: "absolute", inset: "-10%", width: "120%", height: "120%",
          filter: "blur(50px)", opacity: 0.8, pointerEvents: "none", zIndex: 0,
        }}
      />

      {/* Renderer: YouTube iframe / FTP-web (nothing) / native video */}
      {urlType === "youtube" && youtubeId ? (
        <iframe
          key={youtubeId}
          src={`https://www.youtube.com/embed/${youtubeId}?autoplay=1&rel=0&modestbranding=1`}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: "none", zIndex: 1 }}
          allow="autoplay; fullscreen; picture-in-picture"
          allowFullScreen
        />
      ) : (urlType !== "ftp" && urlType !== "web") ? (
        <video
          ref={videoRef}
          style={{ ...getVideoStyle(), display: "block", position: "relative", zIndex: 1 }}
          autoPlay playsInline
          {...({ "webkit-playsinline": "", "x5-playsinline": "" } as any)}
        />
      ) : null}

      {/* Gesture overlay — not needed for YouTube (iframe has own controls) */}
      {urlType !== "youtube" && (
        <div
          style={{ position: "absolute", inset: 0, zIndex: 10 }}
          onClick={handleScreenTap}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        />
      )}

      {FtpWebOverlay}
      {IframeEmbedOverlay}

      {SkipFlashOverlay}
      {SeekHintOverlay}

      {/* Buffering — only for native video, not YouTube */}
      {urlType !== "youtube" && isBuffering && !error && !isAutoplayBlocked && (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", pointerEvents: showRetry ? "auto" : "none", zIndex: 20, gap: 20 }}>
          <Loader2 style={{ width: 56, height: 56, color: "hsl(var(--primary))", animation: "spin 1s linear infinite" }} />
          {showRetry && (
            <button onClick={retryPlayback} style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 24px", borderRadius: 10, background: "rgba(0,0,0,0.7)", border: "1px solid rgba(255,255,255,0.25)", color: "white", cursor: "pointer", fontSize: 14, fontWeight: 600, backdropFilter: "blur(8px)" }}>
              <RotateCcw style={{ width: 16, height: 16 }} /> Retry
            </button>
          )}
        </div>
      )}

      {/* Autoplay blocked — only for native video */}
      {urlType !== "youtube" && isAutoplayBlocked && !error && (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", zIndex: 20, gap: 16, cursor: "pointer" }}
          onClick={() => { videoRef.current?.play().catch(() => {}); setIsAutoplayBlocked(false); }}>
          <div style={{ width: 80, height: 80, borderRadius: "50%", background: "hsl(var(--primary))", boxShadow: "0 0 40px rgba(225,29,72,0.7)", display: "flex", alignItems: "center", justifyContent: "center", animation: "pulse 1.5s ease-in-out infinite" }}>
            <Play style={{ width: 36, height: 36, color: "white", marginLeft: 4 }} />
          </div>
          <span style={{ color: "rgba(255,255,255,0.85)", fontSize: 15, fontWeight: 600, textShadow: "0 2px 8px rgba(0,0,0,0.8)" }}>Tap to Play</span>
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.8)", zIndex: 50 }}>
          <div style={{ padding: 28, borderRadius: 16, background: "rgba(220,38,38,0.15)", border: "1px solid rgba(220,38,38,0.4)", textAlign: "center", maxWidth: 380, margin: "0 16px" }}>
            <h3 style={{ fontSize: 20, fontWeight: 700, color: "white", marginBottom: 8 }}>Playback Error</h3>
            <p style={{ color: "#ccc", marginBottom: 20 }}>{error}</p>
            <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
              <button onClick={retryPlayback} style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 10, background: "hsl(var(--primary))", border: "none", color: "white", cursor: "pointer", fontSize: 14, fontWeight: 600 }}>
                <RotateCcw style={{ width: 16, height: 16 }} /> Retry
              </button>
              <button onClick={() => navigate(fromPage)} style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 10, background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)", color: "white", cursor: "pointer", fontSize: 14, fontWeight: 600 }}>
                <ArrowLeft style={{ width: 16, height: 16 }} /> Go Back
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lock pill */}
      {isLocked && (
        <div style={{ position: "absolute", top: 20, left: "50%", transform: "translateX(-50%)", display: "flex", alignItems: "center", gap: 8, padding: "8px 16px", borderRadius: 999, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.15)", cursor: "pointer", zIndex: 110 }} onClick={toggleLock}>
          <Lock style={{ width: 14, height: 14, color: "hsl(var(--primary))" }} />
          <span style={{ color: "white", fontSize: 12, fontWeight: 600 }}>Screen Locked — Tap to unlock</span>
        </div>
      )}

      {/* Controls overlay */}
      <div
        style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(0,0,0,0.9) 0%, transparent 45%, rgba(0,0,0,0.5) 100%)", display: "flex", flexDirection: "column", justifyContent: "space-between", paddingTop: safeTop, paddingBottom: safeBottom, paddingLeft: safeSide, paddingRight: safeSide, opacity: showControls ? 1 : 0, pointerEvents: showControls ? "auto" : "none", transition: "opacity 0.3s ease", zIndex: 30 }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button onClick={() => navigate(fromPage)} style={ctrlBtnDark()}>
            <ArrowLeft style={{ width: 20, height: 20 }} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ color: "white", fontWeight: 700, fontSize: isMobile ? 15 : 18, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", textShadow: "0 2px 8px rgba(0,0,0,0.8)", margin: 0 }}>{currentTitle}</h2>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
              {isLive && LiveBadge}
              {playlist && <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 11, fontWeight: 500 }}>{playlist.currentIndex + 1} / {playlist.items.length}</span>}
            </div>
          </div>
          <button onClick={toggleLock} style={ctrlBtnDark(isLocked)} title={isLocked ? "Unlock" : "Lock screen"}>
            {isLocked ? <Lock style={{ width: 18, height: 18 }} /> : <Unlock style={{ width: 18, height: 18 }} />}
          </button>
        </div>

        {/* Bottom */}
        <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? 8 : 10 }}>
          {SeekBar}

          {/* Controls row */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            {/* Volume */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1 }}>
              <button onClick={toggleMute} style={ctrlBtnDark()}>
                {isMuted || volume === 0 ? <VolumeX style={{ width: 18, height: 18 }} /> : <Volume2 style={{ width: 18, height: 18 }} />}
              </button>
              {!isMobile && (
                <div style={{ width: 72 }}>
                  <Slider value={[isMuted ? 0 : volume]} max={1} step={0.01}
                    className="cursor-pointer [&>span:first-child]:bg-white/30 [&_[role=slider]]:bg-white [&_[role=slider]]:border-white [&_[role=slider]]:w-3 [&_[role=slider]]:h-3"
                    onValueChange={handleVolume} />
                </div>
              )}
            </div>

            {/* Center */}
            <div style={{ display: "flex", alignItems: "center", gap: isMobile ? 8 : 12 }}>
              <button style={navBtnLandscape(!prevItem, showNavLabel)} disabled={!prevItem} onClick={() => prevItem && goToItem(prevItem, playlist!.currentIndex - 1)} title={prevItem?.name ?? "No previous"}>
                <SkipBack style={{ width: 18, height: 18, flexShrink: 0 }} />
                {showNavLabel && prevItem && <span style={{ fontSize: 11, fontWeight: 600, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", maxWidth: 80 }}>{prevItem.name}</span>}
              </button>
              <button onClick={togglePlay} style={{ width: isMobile ? 52 : 60, height: isMobile ? 52 : 60, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: "hsl(var(--primary))", boxShadow: "0 0 20px rgba(225,29,72,0.6)", color: "white", cursor: "pointer", border: "none", flexShrink: 0 }}>
                {isAutoplayBlocked || !isPlaying ? <Play style={{ width: isMobile ? 22 : 26, height: isMobile ? 22 : 26, marginLeft: 3 }} /> : <Pause style={{ width: isMobile ? 22 : 26, height: isMobile ? 22 : 26 }} />}
              </button>
              <button style={navBtnLandscape(!nextItem, showNavLabel)} disabled={!nextItem} onClick={() => nextItem && goToItem(nextItem, playlist!.currentIndex + 1)} title={nextItem?.name ?? "No next"}>
                {showNavLabel && nextItem && <span style={{ fontSize: 11, fontWeight: 600, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", maxWidth: 80 }}>{nextItem.name}</span>}
                <SkipForward style={{ width: 18, height: 18, flexShrink: 0 }} />
              </button>
            </div>

            {/* Right */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, justifyContent: "flex-end" }}>
              {pipSupported && (
                <button onClick={togglePiP} style={ctrlBtnDark(isPiP)} title={isPiP ? "Exit PiP" : "Picture-in-Picture"}>
                  <PictureInPicture2 style={{ width: 18, height: 18 }} />
                </button>
              )}
              <button onClick={activateMiniPlayer} style={ctrlBtnDark()} title="Mini Player">
                <Minimize2 style={{ width: 18, height: 18 }} />
              </button>
              <button onClick={() => setSettingsOpen(true)} style={ctrlBtnDark()} title="Settings">
                <Settings style={{ width: 18, height: 18 }} />
              </button>
              <button onClick={toggleFullscreen} style={ctrlBtnDark()}>
                {isFullscreen ? <Minimize style={{ width: 18, height: 18 }} /> : <Maximize style={{ width: 18, height: 18 }} />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Locked blocker */}
      {isLocked && <div style={{ position: "absolute", inset: 0, zIndex: 105 }} onClick={e => e.stopPropagation()} />}

      {SettingsSheet}
    </div>
  );
}
