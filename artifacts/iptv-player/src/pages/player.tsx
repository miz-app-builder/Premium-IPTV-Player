import { useEffect, useRef, useState, useCallback } from "react";
import { useLocation } from "wouter";
import Hls from "hls.js";
import {
  ArrowLeft, Play, Pause, Volume2, VolumeX,
  Maximize, Minimize, Loader2, SkipBack, SkipForward,
  PictureInPicture2, Lock, Unlock, RotateCcw,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { useUpdateProgress } from "@workspace/api-client-react";
import { useSkipDuration } from "@/hooks/use-skip-duration";
import { useLockGate } from "@/hooks/use-lock-gate";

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

// ── Helpers ───────────────────────────────────────────────────────────────────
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

export default function PlayerPage() {
  const [, navigate] = useLocation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const searchParams = new URLSearchParams(window.location.search);
  const initUrl   = searchParams.get("url") || "";
  const initTitle = searchParams.get("title") || "Unknown Content";
  const type      = (searchParams.get("type") as "channel" | "movie" | "episode") || "movie";
  const itemIdStr = searchParams.get("id");
  const itemId    = itemIdStr ? parseInt(itemIdStr) : null;
  const fromPage  = searchParams.get("from") || (type === "channel" ? "/live" : "/");

  const { skipSeconds } = useSkipDuration();
  const { checkLock, LockDialog } = useLockGate();

  const [currentUrl, setCurrentUrl]     = useState(initUrl);
  const [currentTitle, setCurrentTitle] = useState(initTitle);

  // ── Playlist ──────────────────────────────────────────────────────────────
  const [playlist, setPlaylist] = useState<Playlist | null>(null);

  useEffect(() => {
    const key = type === "channel" ? "channelPlaylist" : "vodPlaylist";
    const pl = readPlaylist(key);
    setPlaylist(pl);
  }, [type]);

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
    });
  }, [playlist, type, checkLock]);

  // ── Player state ──────────────────────────────────────────────────────────
  const [isPlaying, setIsPlaying]         = useState(true);
  const [volume, setVolume]               = useState(1);
  const [isMuted, setIsMuted]             = useState(false);
  const [progress, setProgress]           = useState(0);
  const [duration, setDuration]           = useState(0);
  const [isFullscreen, setIsFullscreen]   = useState(false);
  const [showControls, setShowControls]   = useState(true);
  const [isBuffering, setIsBuffering]     = useState(true);
  const [error, setError]                 = useState<string | null>(null);
  const [isPiP, setIsPiP]                 = useState(false);
  const [isLocked, setIsLocked]           = useState(false);
  const [skipFlash, setSkipFlash]         = useState<SkipFlash>(null);
  const [seekHint, setSeekHint]           = useState<SeekHint>(null);

  // ── Mobile-specific state ─────────────────────────────────────────────────
  const [isMobile, setIsMobile]             = useState(() => window.innerWidth < 640);
  const [isPortrait, setIsPortrait]         = useState(() => window.innerHeight > window.innerWidth);
  const [isAutoplayBlocked, setIsAutoplayBlocked] = useState(false);
  const [showRetry, setShowRetry]           = useState(false);
  const [showLandscapeHint, setShowLandscapeHint] = useState(false);

  const controlsTimeoutRef    = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipFlashTimerRef     = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seekHintTimerRef      = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bufferingTimeoutRef   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const landscapeHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedProgressRef  = useRef(0);
  const lastTapRef = useRef<{ time: number; side: "left" | "right" } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const updateProgressMutation = useUpdateProgress();

  // ── Mobile / orientation detection ────────────────────────────────────────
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

  // ── Landscape hint (show once when mobile + portrait + playing) ───────────
  useEffect(() => {
    if (!isMobile || !isPortrait || !isPlaying || isFullscreen) return;
    if (landscapeHintTimerRef.current) return; // already shown
    const t = setTimeout(() => {
      setShowLandscapeHint(true);
      landscapeHintTimerRef.current = setTimeout(() => setShowLandscapeHint(false), 4000);
    }, 2000);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying]); // only trigger when playback starts

  // ── Retry playback ────────────────────────────────────────────────────────
  const retryPlayback = useCallback(() => {
    setShowRetry(false);
    setError(null);
    setIsBuffering(true);
    setIsAutoplayBlocked(false);
    // Force re-trigger HLS effect by toggling URL
    const url = currentUrl;
    setCurrentUrl("");
    setTimeout(() => setCurrentUrl(url), 50);
  }, [currentUrl]);

  // ── HLS / native ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!currentUrl || !videoRef.current) return;
    const video = videoRef.current;
    let hls: Hls | null = null;
    setIsBuffering(true);
    setError(null);
    setProgress(0);
    setDuration(0);
    setShowRetry(false);
    setIsAutoplayBlocked(false);

    const tryPlay = () => {
      video.play().catch((err: Error) => {
        if (err.name === "NotAllowedError") {
          // Autoplay blocked — show tap-to-play
          setIsAutoplayBlocked(true);
          setIsBuffering(false);
        }
      });
    };

    if (Hls.isSupported() && (currentUrl.includes(".m3u8") || currentUrl.includes("/hls/"))) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
        maxBufferLength: 20,         // smaller buffer for mobile
        maxMaxBufferLength: 40,
        maxBufferSize: 20 * 1000 * 1000,
        fragLoadingMaxRetry: 4,
        manifestLoadingMaxRetry: 3,
        levelLoadingMaxRetry: 3,
      });
      hls.loadSource(currentUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, tryPlay);
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls?.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls?.recoverMediaError();
          } else {
            // Fatal — try native <video src> fallback
            hls?.destroy();
            hls = null;
            video.src = currentUrl;
            video.load();
            const onMeta = () => tryPlay();
            video.addEventListener("loadedmetadata", onMeta, { once: true });
            video.addEventListener("error", () => setError("Failed to load stream."), { once: true });
          }
        }
      });
    } else if (
      video.canPlayType("application/vnd.apple.mpegurl") ||
      currentUrl.includes(".mp4") ||
      currentUrl.includes(".mkv")
    ) {
      // Native HLS (iOS Safari) or direct video file
      video.src = currentUrl;
      video.load();
      video.addEventListener("loadedmetadata", tryPlay, { once: true });
    } else {
      setError("Video format not supported in this browser.");
    }

    return () => {
      hls?.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [currentUrl]);

  // ── Video events ──────────────────────────────────────────────────────────
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const clearBufTimeout = () => {
      if (bufferingTimeoutRef.current) {
        clearTimeout(bufferingTimeoutRef.current);
        bufferingTimeoutRef.current = null;
      }
    };

    const onPlay      = () => { setIsPlaying(true); setIsAutoplayBlocked(false); };
    const onPause     = () => setIsPlaying(false);
    const onTimeUpdate = () => {
      setProgress(video.currentTime);
      if (itemId && type !== "channel" && video.currentTime - lastSavedProgressRef.current > 10) {
        lastSavedProgressRef.current = video.currentTime;
        updateProgressMutation.mutate({
          itemType: type, itemId,
          data: { positionSeconds: Math.floor(video.currentTime), durationSeconds: Math.floor(video.duration || 0) },
        });
      }
    };
    const onDuration  = () => setDuration(video.duration);
    const onWaiting   = () => {
      setIsBuffering(true);
      clearBufTimeout();
      // Show retry button after 15 seconds of continuous buffering
      bufferingTimeoutRef.current = setTimeout(() => setShowRetry(true), 15000);
    };
    const onPlaying   = () => {
      setIsBuffering(false);
      setShowRetry(false);
      setIsAutoplayBlocked(false);
      clearBufTimeout();
    };
    const onError     = () => { setError("Failed to load media stream."); clearBufTimeout(); };
    const onEnterPiP  = () => setIsPiP(true);
    const onLeavePiP  = () => setIsPiP(false);

    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("durationchange", onDuration);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("error", onError);
    video.addEventListener("enterpictureinpicture", onEnterPiP);
    video.addEventListener("leavepictureinpicture", onLeavePiP);
    return () => {
      clearBufTimeout();
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("durationchange", onDuration);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("error", onError);
      video.removeEventListener("enterpictureinpicture", onEnterPiP);
      video.removeEventListener("leavepictureinpicture", onLeavePiP);
    };
  }, [itemId, type]);

  // ── Save on unmount ───────────────────────────────────────────────────────
  useEffect(() => () => {
    const video = videoRef.current;
    if (itemId && type !== "channel" && video && video.currentTime > 0)
      updateProgressMutation.mutate({
        itemType: type, itemId,
        data: { positionSeconds: Math.floor(video.currentTime), durationSeconds: Math.floor(video.duration || 0) },
      });
  }, [itemId, type]);

  // ── Fullscreen ────────────────────────────────────────────────────────────
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const isLive = type === "channel" || duration === Infinity || isNaN(duration) || duration === 0;

  // ── Controls auto-hide ────────────────────────────────────────────────────
  const resetControlsTimer = useCallback(() => {
    if (isLocked) return;
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => { if (isPlaying) setShowControls(false); }, 3000);
  }, [isPlaying, isLocked]);

  // ── Skip (double-tap) ─────────────────────────────────────────────────────
  const doSkip = useCallback((side: "left" | "right") => {
    const video = videoRef.current;
    if (!video || isLive) return;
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
        case "Escape": if (document.fullscreenElement) document.exitFullscreen(); break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isLocked, doSkip]);

  // ── Actions ───────────────────────────────────────────────────────────────
  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (isAutoplayBlocked || (!isPlaying && v.paused)) {
      v.play().catch(() => {});
      setIsAutoplayBlocked(false);
    } else {
      v.pause();
    }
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
  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await (containerRef.current || document.documentElement).requestFullscreen();
      // On mobile, try to lock landscape
      try {
        await (screen.orientation as any).lock?.("landscape");
      } catch {}
    } else {
      await document.exitFullscreen();
      try { screen.orientation.unlock?.(); } catch {}
    }
  };
  const togglePiP = async () => {
    const v = videoRef.current; if (!v) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch {}
  };
  const toggleLock = () => {
    setIsLocked(prev => {
      if (!prev) { setShowControls(false); }
      else { setShowControls(true); controlsTimeoutRef.current = setTimeout(() => setShowControls(false), 3000); }
      return !prev;
    });
  };

  // ── Tap handler ───────────────────────────────────────────────────────────
  const handleScreenTap = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    if (isLocked) return;
    // If autoplay blocked, first tap plays
    if (isAutoplayBlocked) {
      videoRef.current?.play().catch(() => {});
      setIsAutoplayBlocked(false);
      return;
    }
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const clientX = "touches" in e
      ? (e as React.TouchEvent).changedTouches[0]?.clientX ?? rect.left + rect.width / 2
      : (e as React.MouseEvent).clientX;
    const side: "left" | "right" = clientX < rect.left + rect.width / 2 ? "left" : "right";
    const now = Date.now();
    const last = lastTapRef.current;

    if (last && now - last.time < 300 && last.side === side) {
      lastTapRef.current = null;
      doSkip(side);
    } else {
      lastTapRef.current = { time: now, side };
      setTimeout(() => {
        if (lastTapRef.current && lastTapRef.current.time === now) {
          lastTapRef.current = null;
          if (showControls) setShowControls(false);
          else resetControlsTimer();
        }
      }, 300);
    }
  }, [isLocked, isAutoplayBlocked, doSkip, showControls, resetControlsTimer]);

  // ── Swipe-to-seek (VOD only) ──────────────────────────────────────────────
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (isLocked) return;
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  }, [isLocked]);

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    if (isLocked || !touchStartRef.current || isLive) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) <= Math.abs(dy)) return;
    const video = videoRef.current;
    if (!video || !duration || !isFinite(duration)) return;
    const containerW = containerRef.current?.offsetWidth || 400;
    const seekDelta = (dx / containerW) * (duration / 4);
    const newTime = Math.max(0, Math.min(video.currentTime + seekDelta, duration));
    video.currentTime = newTime;
    setProgress(newTime);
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

  // ── Style helpers ─────────────────────────────────────────────────────────
  const ctrlBtn = (active = false): React.CSSProperties => ({
    width: isMobile ? 40 : 44, height: isMobile ? 40 : 44,
    borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
    background: active ? "hsl(var(--primary))" : "rgba(0,0,0,0.45)", backdropFilter: "blur(8px)",
    border: `1px solid ${active ? "hsl(var(--primary))" : "rgba(255,255,255,0.15)"}`,
    color: "white", cursor: "pointer", transition: "all 0.2s", flexShrink: 0,
  });

  // On mobile for Live, prev/next shows ONLY icon (no channel name text)
  const showNavLabel = isLive && !isMobile;

  const navBtn = (disabled: boolean, showName = false, _name = ""): React.CSSProperties => ({
    display: "flex", alignItems: "center", gap: showName ? 8 : 0,
    padding: showName ? "6px 14px 6px 8px" : "0",
    borderRadius: showName ? 999 : "50%",
    width: showName ? "auto" : (isMobile ? 40 : 44),
    height: showName ? "auto" : (isMobile ? 40 : 44),
    minHeight: isMobile ? 40 : 44,
    background: disabled ? "rgba(0,0,0,0.25)" : "rgba(0,0,0,0.55)",
    backdropFilter: "blur(10px)",
    border: "1px solid rgba(255,255,255,0.15)",
    color: disabled ? "rgba(255,255,255,0.3)" : "white",
    cursor: disabled ? "not-allowed" : "pointer",
    transition: "all 0.2s", flexShrink: 0, maxWidth: 180,
    justifyContent: "center",
  });

  // Safe-area-aware padding
  const safeTop    = "max(20px, env(safe-area-inset-top))";
  const safeBottom = "max(20px, env(safe-area-inset-bottom))";
  const safeSide   = "max(16px, env(safe-area-inset-left))";

  return (
    <div
      ref={containerRef}
      style={{ position: "fixed", inset: 0, background: "#000", zIndex: 100, display: "flex", flexDirection: "column", userSelect: "none", overflow: "hidden" }}
      onMouseMove={resetControlsTimer}
      onMouseLeave={() => isPlaying && !isLocked && setShowControls(false)}
    >
      {/* Lock dialog */}
      {LockDialog}

      {/* Video */}
      <video
        ref={videoRef}
        style={{ width: "100%", height: "100%", objectFit: "contain" }}
        autoPlay
        playsInline
        webkit-playsinline=""
        x5-playsinline=""
      />

      {/* Gesture overlay */}
      <div
        style={{ position: "absolute", inset: 0, zIndex: 10 }}
        onClick={handleScreenTap}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      />

      {/* Skip flash */}
      {skipFlash && (
        <div style={{
          position: "absolute", top: 0, bottom: 0,
          [skipFlash.side === "left" ? "left" : "right"]: 0, width: "40%",
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8,
          background: "rgba(255,255,255,0.08)",
          borderRadius: skipFlash.side === "left" ? "0 999px 999px 0" : "999px 0 0 999px",
          zIndex: 15, pointerEvents: "none",
          animation: "fadeIn 0.15s ease",
        }}>
          {skipFlash.side === "left"
            ? <SkipBack style={{ width: 40, height: 40, color: "white" }} />
            : <SkipForward style={{ width: 40, height: 40, color: "white" }} />}
          <span style={{ color: "white", fontSize: 18, fontWeight: 700, textShadow: "0 2px 8px rgba(0,0,0,0.8)" }}>
            {skipFlash.side === "left" ? "-" : "+"}{skipSeconds * skipFlash.count}s
          </span>
        </div>
      )}

      {/* Seek hint */}
      {seekHint && (
        <div style={{
          position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)",
          padding: "10px 20px", borderRadius: 12,
          background: "rgba(0,0,0,0.7)", backdropFilter: "blur(8px)",
          border: "1px solid rgba(255,255,255,0.2)",
          zIndex: 16, pointerEvents: "none", animation: "fadeIn 0.15s ease",
        }}>
          <span style={{ color: "white", fontSize: 16, fontWeight: 700 }}>
            {seekHint.delta >= 0 ? "▶" : "◀"} {formatTime(progress)}
          </span>
        </div>
      )}

      {/* Buffering spinner + optional retry */}
      {isBuffering && !error && !isAutoplayBlocked && (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", pointerEvents: showRetry ? "auto" : "none", zIndex: 20, gap: 20 }}>
          <Loader2 style={{ width: 56, height: 56, color: "hsl(var(--primary))", animation: "spin 1s linear infinite" }} />
          {showRetry && (
            <button
              onClick={retryPlayback}
              style={{
                display: "flex", alignItems: "center", gap: 8,
                padding: "10px 24px", borderRadius: 10,
                background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.25)",
                color: "white", cursor: "pointer", fontSize: 14, fontWeight: 600,
                backdropFilter: "blur(8px)",
              }}
            >
              <RotateCcw style={{ width: 16, height: 16 }} />
              Retry
            </button>
          )}
        </div>
      )}

      {/* Autoplay blocked — tap to play */}
      {isAutoplayBlocked && !error && (
        <div
          style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", zIndex: 20, gap: 16, cursor: "pointer" }}
          onClick={() => { videoRef.current?.play().catch(() => {}); setIsAutoplayBlocked(false); }}
        >
          <div style={{
            width: 80, height: 80, borderRadius: "50%",
            background: "hsl(var(--primary))", boxShadow: "0 0 40px rgba(225,29,72,0.7)",
            display: "flex", alignItems: "center", justifyContent: "center",
            animation: "pulse 1.5s ease-in-out infinite",
          }}>
            <Play style={{ width: 36, height: 36, color: "white", marginLeft: 4 }} />
          </div>
          <span style={{ color: "rgba(255,255,255,0.85)", fontSize: 15, fontWeight: 600, textShadow: "0 2px 8px rgba(0,0,0,0.8)" }}>
            Tap to Play
          </span>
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

      {/* Landscape hint toast (mobile portrait only) */}
      {showLandscapeHint && isMobile && isPortrait && (
        <div style={{
          position: "absolute", bottom: 100, left: "50%", transform: "translateX(-50%)",
          display: "flex", alignItems: "center", gap: 8,
          padding: "10px 18px", borderRadius: 999,
          background: "rgba(0,0,0,0.75)", backdropFilter: "blur(10px)",
          border: "1px solid rgba(255,255,255,0.15)",
          zIndex: 25, pointerEvents: "none",
          animation: "fadeIn 0.3s ease",
          whiteSpace: "nowrap",
        }}>
          <span style={{ fontSize: 18 }}>📱</span>
          <span style={{ color: "white", fontSize: 13, fontWeight: 600 }}>Rotate for better view</span>
        </div>
      )}

      {/* Lock pill */}
      {isLocked && (
        <div style={{ position: "absolute", top: 20, left: "50%", transform: "translateX(-50%)", display: "flex", alignItems: "center", gap: 8, padding: "8px 16px", borderRadius: 999, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.15)", cursor: "pointer", zIndex: 110 }}
          onClick={toggleLock}>
          <Lock style={{ width: 14, height: 14, color: "hsl(var(--primary))" }} />
          <span style={{ color: "white", fontSize: 12, fontWeight: 600 }}>Screen Locked — Tap to unlock</span>
        </div>
      )}

      {/* Controls overlay */}
      <div
        style={{
          position: "absolute", inset: 0,
          background: "linear-gradient(to top, rgba(0,0,0,0.9) 0%, transparent 45%, rgba(0,0,0,0.5) 100%)",
          display: "flex", flexDirection: "column", justifyContent: "space-between",
          paddingTop: safeTop,
          paddingBottom: safeBottom,
          paddingLeft: safeSide,
          paddingRight: safeSide,
          opacity: showControls ? 1 : 0,
          pointerEvents: showControls ? "auto" : "none",
          transition: "opacity 0.3s ease",
          zIndex: 30,
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button onClick={() => navigate(fromPage)} style={ctrlBtn()}>
            <ArrowLeft style={{ width: isMobile ? 18 : 20, height: isMobile ? 18 : 20 }} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ color: "white", fontWeight: 700, fontSize: isMobile ? 15 : 18, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", textShadow: "0 2px 8px rgba(0,0,0,0.8)", margin: 0 }}>{currentTitle}</h2>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
              {isLive && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 4, background: "hsl(var(--primary))", color: "white", fontSize: 11, fontWeight: 700, letterSpacing: 1, boxShadow: "0 0 10px rgba(225,29,72,0.8)" }}>
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "white", display: "inline-block" }} />
                  LIVE
                </span>
              )}
              {playlist && (
                <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 11, fontWeight: 500 }}>
                  {playlist.currentIndex + 1} / {playlist.items.length}
                </span>
              )}
            </div>
          </div>
          <button onClick={toggleLock} style={ctrlBtn(isLocked)} title={isLocked ? "Unlock" : "Lock screen"}>
            {isLocked ? <Lock style={{ width: 18, height: 18 }} /> : <Unlock style={{ width: 18, height: 18 }} />}
          </button>
        </div>

        {/* Bottom area */}
        <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? 8 : 10 }}>

          {/* Seek bar */}
          {isLive ? (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ flex: 1, height: 4, background: "rgba(255,255,255,0.15)", borderRadius: 2, overflow: "hidden", position: "relative" }}>
                <div style={{ position: "absolute", inset: 0, background: "hsl(var(--primary))", borderRadius: 2 }} />
              </div>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "white", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "hsl(var(--primary))", display: "inline-block", boxShadow: "0 0 6px hsl(var(--primary))", animation: "pulse 1.5s ease-in-out infinite" }} />
                LIVE
              </span>
            </div>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ color: "rgba(255,255,255,0.8)", fontSize: 12, fontWeight: 500, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{formatTime(progress)}</span>
              <div style={{ flex: 1 }}>
                <Slider
                  value={[progress]} max={duration || 100} step={1}
                  className="cursor-pointer [&>span:first-child]:bg-white/30 [&_[role=slider]]:bg-primary [&_[role=slider]]:border-primary [&_[role=slider]]:w-4 [&_[role=slider]]:h-4"
                  onValueChange={handleSeek}
                />
              </div>
              <span style={{ color: "rgba(255,255,255,0.8)", fontSize: 12, fontWeight: 500, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{formatTime(duration)}</span>
            </div>
          )}

          {/* Main controls row */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>

            {/* Left: volume (hide slider on mobile) */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1 }}>
              <button onClick={toggleMute} style={ctrlBtn()}>
                {isMuted || volume === 0 ? <VolumeX style={{ width: 18, height: 18 }} /> : <Volume2 style={{ width: 18, height: 18 }} />}
              </button>
              {/* Volume slider — hidden on mobile (use hardware buttons) */}
              {!isMobile && (
                <div style={{ width: 72 }}>
                  <Slider value={[isMuted ? 0 : volume]} max={1} step={0.01}
                    className="cursor-pointer [&>span:first-child]:bg-white/30 [&_[role=slider]]:bg-white [&_[role=slider]]:border-white [&_[role=slider]]:w-3 [&_[role=slider]]:h-3"
                    onValueChange={handleVolume}
                  />
                </div>
              )}
            </div>

            {/* Center: prev / play-pause / next */}
            <div style={{ display: "flex", alignItems: "center", gap: isMobile ? 8 : 12 }}>
              {/* ◀ Prev */}
              <button
                style={navBtn(!prevItem, showNavLabel, prevItem?.name ?? "")}
                disabled={!prevItem}
                onClick={() => prevItem && goToItem(prevItem, playlist!.currentIndex - 1)}
                title={prevItem ? prevItem.name : "No previous"}
              >
                <SkipBack style={{ width: 18, height: 18, flexShrink: 0 }} />
                {showNavLabel && prevItem && (
                  <span style={{ fontSize: 11, fontWeight: 600, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", maxWidth: 80 }}>
                    {prevItem.name}
                  </span>
                )}
              </button>

              {/* ⏸ Play/Pause */}
              <button
                onClick={togglePlay}
                style={{ width: isMobile ? 52 : 60, height: isMobile ? 52 : 60, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: "hsl(var(--primary))", boxShadow: "0 0 20px rgba(225,29,72,0.6)", color: "white", cursor: "pointer", border: "none", flexShrink: 0 }}
              >
                {isAutoplayBlocked
                  ? <Play style={{ width: isMobile ? 22 : 26, height: isMobile ? 22 : 26, marginLeft: 3 }} />
                  : isPlaying
                    ? <Pause style={{ width: isMobile ? 22 : 26, height: isMobile ? 22 : 26 }} />
                    : <Play style={{ width: isMobile ? 22 : 26, height: isMobile ? 22 : 26, marginLeft: 3 }} />
                }
              </button>

              {/* ▶ Next */}
              <button
                style={navBtn(!nextItem, showNavLabel, nextItem?.name ?? "")}
                disabled={!nextItem}
                onClick={() => nextItem && goToItem(nextItem, playlist!.currentIndex + 1)}
                title={nextItem ? nextItem.name : "No next"}
              >
                {showNavLabel && nextItem && (
                  <span style={{ fontSize: 11, fontWeight: 600, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", maxWidth: 80 }}>
                    {nextItem.name}
                  </span>
                )}
                <SkipForward style={{ width: 18, height: 18, flexShrink: 0 }} />
              </button>
            </div>

            {/* Right: PiP + fullscreen */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, justifyContent: "flex-end" }}>
              {pipSupported && !isMobile && (
                <button onClick={togglePiP} style={ctrlBtn(isPiP)} title={isPiP ? "Exit PiP" : "Picture-in-Picture"}>
                  <PictureInPicture2 style={{ width: 18, height: 18 }} />
                </button>
              )}
              <button onClick={toggleFullscreen} style={ctrlBtn()}>
                {isFullscreen ? <Minimize style={{ width: 18, height: 18 }} /> : <Maximize style={{ width: 18, height: 18 }} />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Locked touch-blocker */}
      {isLocked && <div style={{ position: "absolute", inset: 0, zIndex: 105 }} onClick={e => e.stopPropagation()} />}

      <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }
        @keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:0.4; } }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
