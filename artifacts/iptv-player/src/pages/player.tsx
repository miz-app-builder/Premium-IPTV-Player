import { useEffect, useRef, useState, useCallback } from "react";
import { useLocation } from "wouter";
import Hls from "hls.js";
import {
  ArrowLeft, Play, Pause, Volume2, VolumeX,
  Maximize, Minimize, Loader2, SkipBack, SkipForward,
  PictureInPicture2, Lock, Unlock, Tv,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { useUpdateProgress } from "@workspace/api-client-react";

// ── Types ────────────────────────────────────────────────────────────────────
interface PlaylistChannel {
  id: number;
  name: string;
  streamUrl: string;
  logoUrl: string | null;
}
interface ChannelPlaylist {
  channels: PlaylistChannel[];
  currentIndex: number;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function readPlaylist(): ChannelPlaylist | null {
  try {
    const raw = sessionStorage.getItem("channelPlaylist");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function PlayerPage() {
  const [, navigate] = useLocation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const searchParams = new URLSearchParams(window.location.search);
  const url = searchParams.get("url");
  const title = searchParams.get("title") || "Unknown Content";
  const type = (searchParams.get("type") as any) || "movie";
  const itemIdStr = searchParams.get("id");
  const itemId = itemIdStr ? parseInt(itemIdStr) : null;

  // ── Channel playlist (live TV only) ──────────────────────────────────────
  // Re-read from sessionStorage every time the URL changes so prev/next
  // keeps working after the first navigation.
  const [playlist, setPlaylist] = useState<ChannelPlaylist | null>(null);

  useEffect(() => {
    if (type === "channel") {
      setPlaylist(readPlaylist());
    }
  }, [type, url]); // url changes on every channel navigation → re-reads updated index

  const prevChannel = playlist && playlist.currentIndex > 0
    ? playlist.channels[playlist.currentIndex - 1]
    : null;
  const nextChannel = playlist && playlist.currentIndex < playlist.channels.length - 1
    ? playlist.channels[playlist.currentIndex + 1]
    : null;

  const goToChannel = useCallback((ch: PlaylistChannel, newIndex: number) => {
    if (!playlist) return;
    const updated: ChannelPlaylist = { channels: playlist.channels, currentIndex: newIndex };
    sessionStorage.setItem("channelPlaylist", JSON.stringify(updated));
    navigate(`/player?url=${encodeURIComponent(ch.streamUrl)}&title=${encodeURIComponent(ch.name)}&type=channel&id=${ch.id}`);
  }, [playlist, navigate]);

  // ── Player state ─────────────────────────────────────────────────────────
  const [isPlaying, setIsPlaying] = useState(true);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isBuffering, setIsBuffering] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPiP, setIsPiP] = useState(false);
  const [isLocked, setIsLocked] = useState(false);

  const controlsTimeoutRef = useRef<NodeJS.Timeout>();
  const updateProgressMutation = useUpdateProgress();
  const lastSavedProgressRef = useRef(0);

  // ── HLS / native init ────────────────────────────────────────────────────
  useEffect(() => {
    if (!url || !videoRef.current) return;
    const video = videoRef.current;
    let hls: Hls | null = null;

    setIsBuffering(true);
    setError(null);
    setProgress(0);
    setDuration(0);

    if (Hls.isSupported() && (url.includes(".m3u8") || url.includes("/hls/"))) {
      hls = new Hls({ enableWorker: true, lowLatencyMode: true, backBufferLength: 90 });
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}));
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) hls?.startLoad();
          else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls?.recoverMediaError();
          else { hls?.destroy(); setError("Fatal playback error occurred."); }
        }
      });
    } else if (
      video.canPlayType("application/vnd.apple.mpegurl") ||
      url.includes(".mp4") || url.includes(".mkv")
    ) {
      video.src = url;
      video.addEventListener("loadedmetadata", () => video.play().catch(() => {}));
    } else {
      setError("Video format not supported in this browser.");
    }

    return () => { hls?.destroy(); video.removeAttribute("src"); video.load(); };
  }, [url]);

  // ── Video events ─────────────────────────────────────────────────────────
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onTimeUpdate = () => {
      setProgress(video.currentTime);
      if (itemId && type !== "channel" && video.currentTime - lastSavedProgressRef.current > 10) {
        lastSavedProgressRef.current = video.currentTime;
        updateProgressMutation.mutate({
          itemType: type, itemId,
          data: { positionSeconds: Math.floor(video.currentTime), durationSeconds: Math.floor(video.duration || 0) }
        });
      }
    };
    const onDuration = () => setDuration(video.duration);
    const onWaiting = () => setIsBuffering(true);
    const onPlaying = () => setIsBuffering(false);
    const onError = () => setError("Failed to load media stream.");
    const onEnterPiP = () => setIsPiP(true);
    const onLeavePiP = () => setIsPiP(false);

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

  // ── Save progress on unmount ──────────────────────────────────────────────
  useEffect(() => {
    return () => {
      const video = videoRef.current;
      if (itemId && type !== "channel" && video && video.currentTime > 0) {
        updateProgressMutation.mutate({
          itemType: type, itemId,
          data: { positionSeconds: Math.floor(video.currentTime), durationSeconds: Math.floor(video.duration || 0) }
        });
      }
    };
  }, [itemId, type]);

  // ── Fullscreen listener ───────────────────────────────────────────────────
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // ── Controls auto-hide ────────────────────────────────────────────────────
  const resetControlsTimer = useCallback(() => {
    if (isLocked) return;
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      if (isPlaying) setShowControls(false);
    }, 3000);
  }, [isPlaying, isLocked]);

  // ── Keyboard ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isLocked) return;
      const video = videoRef.current;
      if (!video) return;
      switch (e.code) {
        case "Space": e.preventDefault(); togglePlay(); break;
        case "ArrowRight":
          if (!isLive) { video.currentTime = Math.min(video.currentTime + 10, duration); }
          break;
        case "ArrowLeft":
          if (!isLive) { video.currentTime = Math.max(video.currentTime - 10, 0); }
          break;
        case "Escape":
          if (document.fullscreenElement) document.exitFullscreen();
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isLocked, duration]);

  // ── Actions ───────────────────────────────────────────────────────────────
  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (isPlaying) video.pause(); else video.play();
  };

  const handleSeek = (value: number[]) => {
    if (videoRef.current) { videoRef.current.currentTime = value[0]; setProgress(value[0]); }
  };

  const handleVolume = (value: number[]) => {
    const v = value[0];
    setVolume(v); setIsMuted(v === 0);
    if (videoRef.current) videoRef.current.volume = v;
  };

  const toggleMute = () => {
    if (videoRef.current) {
      const newMuted = !isMuted;
      setIsMuted(newMuted);
      videoRef.current.volume = newMuted ? 0 : volume;
    }
  };

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await (containerRef.current || document.documentElement).requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  };

  const togglePiP = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch { /* not supported */ }
  };

  const toggleLock = () => {
    setIsLocked(prev => {
      if (!prev) {
        setShowControls(false);
      } else {
        setShowControls(true);
        if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
        controlsTimeoutRef.current = setTimeout(() => setShowControls(false), 3000);
      }
      return !prev;
    });
  };

  const formatTime = (seconds: number) => {
    if (!seconds || isNaN(seconds) || !isFinite(seconds)) return "00:00";
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const isLive = type === "channel" || duration === Infinity || isNaN(duration) || duration === 0;
  const pipSupported =
    typeof document !== "undefined" &&
    "pictureInPictureEnabled" in document &&
    (document as any).pictureInPictureEnabled;

  // ── Style helpers ─────────────────────────────────────────────────────────
  const ctrlBtn = (active = false): React.CSSProperties => ({
    width: 44, height: 44, borderRadius: "50%",
    display: "flex", alignItems: "center", justifyContent: "center",
    background: active ? "hsl(var(--primary))" : "rgba(0,0,0,0.45)",
    backdropFilter: "blur(8px)",
    border: `1px solid ${active ? "hsl(var(--primary))" : "rgba(255,255,255,0.15)"}`,
    color: "white", cursor: "pointer", transition: "all 0.2s",
    flexShrink: 0,
  });

  const channelNavBtn = (disabled: boolean): React.CSSProperties => ({
    display: "flex", alignItems: "center", gap: 8,
    padding: "6px 14px 6px 8px", borderRadius: 999,
    background: disabled ? "rgba(0,0,0,0.25)" : "rgba(0,0,0,0.55)",
    backdropFilter: "blur(10px)",
    border: "1px solid rgba(255,255,255,0.15)",
    color: disabled ? "rgba(255,255,255,0.3)" : "white",
    cursor: disabled ? "not-allowed" : "pointer",
    transition: "all 0.2s",
    flexShrink: 0,
    maxWidth: 180,
  });

  return (
    <div
      ref={containerRef}
      style={{ position: "fixed", inset: 0, background: "#000", zIndex: 100, display: "flex", flexDirection: "column", userSelect: "none" }}
      onMouseMove={resetControlsTimer}
      onTouchStart={resetControlsTimer}
      onMouseLeave={() => isPlaying && !isLocked && setShowControls(false)}
      onClick={() => { if (!isLocked) togglePlay(); }}
    >
      <video
        ref={videoRef}
        style={{ width: "100%", height: "100%", objectFit: "contain" }}
        autoPlay
        playsInline
      />

      {/* Buffering */}
      {isBuffering && !error && (
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
          <Loader2 style={{ width: 56, height: 56, color: "hsl(var(--primary))", animation: "spin 1s linear infinite" }} />
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.8)", zIndex: 50 }}>
          <div style={{ padding: 28, borderRadius: 16, background: "rgba(220,38,38,0.15)", border: "1px solid rgba(220,38,38,0.4)", textAlign: "center", maxWidth: 380 }}>
            <h3 style={{ fontSize: 20, fontWeight: 700, color: "white", marginBottom: 8 }}>Playback Error</h3>
            <p style={{ color: "#ccc", marginBottom: 20 }}>{error}</p>
            <button
              onClick={() => window.history.back()}
              style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 10, background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)", color: "white", cursor: "pointer", fontSize: 14, fontWeight: 600 }}
            >
              <ArrowLeft style={{ width: 16, height: 16 }} /> Go Back
            </button>
          </div>
        </div>
      )}

      {/* Lock indicator */}
      {isLocked && (
        <div
          style={{ position: "absolute", top: 20, left: "50%", transform: "translateX(-50%)", display: "flex", alignItems: "center", gap: 8, padding: "8px 16px", borderRadius: 999, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.15)", cursor: "pointer", zIndex: 110 }}
          onClick={(e) => { e.stopPropagation(); toggleLock(); }}
        >
          <Lock style={{ width: 14, height: 14, color: "hsl(var(--primary))" }} />
          <span style={{ color: "white", fontSize: 12, fontWeight: 600 }}>Screen Locked — Tap to unlock</span>
        </div>
      )}

      {/* Controls overlay */}
      <div
        style={{
          position: "absolute", inset: 0,
          background: "linear-gradient(to top, rgba(0,0,0,0.88) 0%, transparent 40%, rgba(0,0,0,0.5) 100%)",
          display: "flex", flexDirection: "column", justifyContent: "space-between",
          padding: 20,
          opacity: showControls ? 1 : 0,
          pointerEvents: showControls ? "auto" : "none",
          transition: "opacity 0.3s ease",
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* ── Header ── */}
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button onClick={() => window.history.back()} style={ctrlBtn()}>
            <ArrowLeft style={{ width: 20, height: 20 }} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ color: "white", fontWeight: 700, fontSize: 18, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", textShadow: "0 2px 8px rgba(0,0,0,0.8)", margin: 0 }}>{title}</h2>
            {isLive && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4, marginTop: 4, padding: "2px 8px", borderRadius: 4, background: "hsl(var(--primary))", color: "white", fontSize: 11, fontWeight: 700, letterSpacing: 1, boxShadow: "0 0 10px rgba(225,29,72,0.8)" }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "white", display: "inline-block" }} />
                LIVE
              </span>
            )}
            {playlist && (
              <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 11, margin: "2px 0 0", fontWeight: 500 }}>
                {playlist.currentIndex + 1} / {playlist.channels.length}
              </p>
            )}
          </div>
          <button onClick={toggleLock} style={ctrlBtn(isLocked)} title={isLocked ? "Unlock" : "Lock screen"}>
            {isLocked ? <Lock style={{ width: 18, height: 18 }} /> : <Unlock style={{ width: 18, height: 18 }} />}
          </button>
        </div>

        {/* ── Bottom controls ── */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Seek bar — VOD only */}
          {!isLive && (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ color: "rgba(255,255,255,0.8)", fontSize: 12, fontWeight: 500, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{formatTime(progress)}</span>
              <div style={{ flex: 1 }}>
                <Slider
                  value={[progress]}
                  max={duration || 100}
                  step={1}
                  className="cursor-pointer [&>span:first-child]:bg-white/30 [&_[role=slider]]:bg-primary [&_[role=slider]]:border-primary [&_[role=slider]]:w-4 [&_[role=slider]]:h-4"
                  onValueChange={handleSeek}
                />
              </div>
              <span style={{ color: "rgba(255,255,255,0.8)", fontSize: 12, fontWeight: 500, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{formatTime(duration)}</span>
            </div>
          )}

          {/* Main row */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>

            {/* Left: volume */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1 }}>
              <button onClick={toggleMute} style={ctrlBtn()}>
                {isMuted || volume === 0
                  ? <VolumeX style={{ width: 18, height: 18 }} />
                  : <Volume2 style={{ width: 18, height: 18 }} />}
              </button>
              <div style={{ width: 72 }}>
                <Slider
                  value={[isMuted ? 0 : volume]}
                  max={1} step={0.01}
                  className="cursor-pointer [&>span:first-child]:bg-white/30 [&_[role=slider]]:bg-white [&_[role=slider]]:border-white [&_[role=slider]]:w-3 [&_[role=slider]]:h-3"
                  onValueChange={handleVolume}
                />
              </div>
            </div>

            {/* Center: prev-channel / play-pause / next-channel */}
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {/* Previous channel button */}
              {isLive ? (
                <button
                  onClick={() => prevChannel && goToChannel(prevChannel, playlist!.currentIndex - 1)}
                  style={channelNavBtn(!prevChannel)}
                  disabled={!prevChannel}
                  title={prevChannel ? `Previous: ${prevChannel.name}` : "No previous channel"}
                >
                  <SkipBack style={{ width: 16, height: 16, flexShrink: 0 }} />
                  {prevChannel ? (
                    <span style={{ fontSize: 11, fontWeight: 600, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
                      {prevChannel.name}
                    </span>
                  ) : (
                    <span style={{ fontSize: 11, opacity: 0.5 }}>No prev</span>
                  )}
                </button>
              ) : (
                <button
                  onClick={() => { if (videoRef.current) videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10); }}
                  style={ctrlBtn()}
                  title="Skip back 10s"
                >
                  <SkipBack style={{ width: 18, height: 18 }} />
                </button>
              )}

              {/* Play / Pause */}
              <button
                onClick={togglePlay}
                style={{
                  width: 60, height: 60, borderRadius: "50%",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: "hsl(var(--primary))",
                  boxShadow: "0 0 20px rgba(225,29,72,0.6)",
                  color: "white", cursor: "pointer", border: "none",
                  flexShrink: 0,
                }}
              >
                {isPlaying
                  ? <Pause style={{ width: 26, height: 26 }} />
                  : <Play style={{ width: 26, height: 26, marginLeft: 3 }} />}
              </button>

              {/* Next channel button */}
              {isLive ? (
                <button
                  onClick={() => nextChannel && goToChannel(nextChannel, playlist!.currentIndex + 1)}
                  style={channelNavBtn(!nextChannel)}
                  disabled={!nextChannel}
                  title={nextChannel ? `Next: ${nextChannel.name}` : "No next channel"}
                >
                  {nextChannel ? (
                    <span style={{ fontSize: 11, fontWeight: 600, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
                      {nextChannel.name}
                    </span>
                  ) : (
                    <span style={{ fontSize: 11, opacity: 0.5 }}>No next</span>
                  )}
                  <SkipForward style={{ width: 16, height: 16, flexShrink: 0 }} />
                </button>
              ) : (
                <button
                  onClick={() => { if (videoRef.current) videoRef.current.currentTime = Math.min(videoRef.current.currentTime + 10, duration); }}
                  style={ctrlBtn()}
                  title="Skip forward 10s"
                >
                  <SkipForward style={{ width: 18, height: 18 }} />
                </button>
              )}
            </div>

            {/* Right: PiP + fullscreen */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, justifyContent: "flex-end" }}>
              {pipSupported && (
                <button onClick={togglePiP} style={ctrlBtn(isPiP)} title={isPiP ? "Exit PiP" : "Picture-in-Picture"}>
                  <PictureInPicture2 style={{ width: 18, height: 18 }} />
                </button>
              )}
              <button onClick={toggleFullscreen} style={ctrlBtn()} title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}>
                {isFullscreen ? <Minimize style={{ width: 18, height: 18 }} /> : <Maximize style={{ width: 18, height: 18 }} />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Locked touch-blocker */}
      {isLocked && (
        <div style={{ position: "absolute", inset: 0, zIndex: 105 }} onClick={e => e.stopPropagation()} />
      )}
    </div>
  );
}
