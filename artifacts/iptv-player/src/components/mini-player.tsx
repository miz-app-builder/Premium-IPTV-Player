import React, { useEffect, useRef } from "react";
import { useLocation } from "wouter";
import Hls from "hls.js";
import { X, Maximize2, Tv } from "lucide-react";
import { useMiniPlayer } from "@/contexts/mini-player-context";

export default function MiniPlayer() {
  const { miniPlayer, dismissMiniPlayer } = useMiniPlayer();
  const [location, navigate] = useLocation();
  const videoRef = useRef<HTMLVideoElement>(null);

  const isPlayerRoute = location.startsWith("/player");

  useEffect(() => {
    if (!miniPlayer || isPlayerRoute || !videoRef.current) return;

    const video = videoRef.current;
    let hls: Hls | null = null;

    const tryPlay = () => {
      video.play().catch(() => {});
    };

    if (Hls.isSupported() && (miniPlayer.url.includes(".m3u8") || miniPlayer.url.includes("/hls/"))) {
      hls = new Hls({ enableWorker: true, lowLatencyMode: true });
      hls.loadSource(miniPlayer.url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, tryPlay);
    } else {
      video.src = miniPlayer.url;
      video.load();
      video.addEventListener("loadedmetadata", tryPlay, { once: true });
    }

    return () => {
      if (hls) hls.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [miniPlayer, isPlayerRoute]);

  if (!miniPlayer || isPlayerRoute) return null;

  const handleReturnToPlayer = () => {
    let returnUrl = `/player?url=${encodeURIComponent(miniPlayer.url)}&title=${encodeURIComponent(miniPlayer.title)}&type=${miniPlayer.type}`;
    if (miniPlayer.id) returnUrl += `&id=${miniPlayer.id}`;
    if (miniPlayer.fromPage) returnUrl += `&from=${encodeURIComponent(miniPlayer.fromPage)}`;
    navigate(returnUrl);
  };

  const type = miniPlayer.type as "channel" | "movie" | "series";

  return (
    <div
      className="fixed bottom-[80px] md:bottom-6 right-4 md:right-6 z-[9999] flex flex-col overflow-hidden rounded-xl shadow-2xl animate-in fade-in slide-in-from-bottom-5"
      style={{
        width: "clamp(220px, 100vw - 32px, 300px)",
        backgroundColor: "#09090b", // zinc-950
        border: "1px solid rgba(63,63,70,0.8)", // zinc-800
      }}
    >
      {/* ── Video area ─────────────────────────────────────────────── */}
      <div
        className="relative w-full aspect-video bg-black flex items-center justify-center cursor-pointer group"
        onClick={handleReturnToPlayer}
      >
        <video
          ref={videoRef}
          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
          muted
          autoPlay
          playsInline
        />

        {/* Fallback icon — visible when video hasn't loaded yet */}
        <Tv className="w-7 h-7 text-zinc-700 opacity-40 pointer-events-none relative z-10" />

        {/* Type badge — top-left */}
        <div className="absolute top-2 left-2 z-20">
          {type === "channel" ? (
            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-red-600/90 text-[10px] font-bold text-white uppercase tracking-widest backdrop-blur-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              Live
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded-full bg-zinc-700/90 text-[10px] font-semibold text-white uppercase tracking-widest backdrop-blur-sm">
              {type === "movie" ? "Film" : "Series"}
            </span>
          )}
        </div>

        {/* Dismiss — top-right, floating over video */}
        <button
          className="absolute top-2 right-2 z-20 w-6 h-6 rounded-full bg-black/50 text-white/70 hover:text-white hover:bg-black/80 flex items-center justify-center backdrop-blur-sm transition-colors"
          onClick={(e) => { e.stopPropagation(); dismissMiniPlayer(); }}
          aria-label="Close mini player"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* ── Progress bar ───────────────────────────────────────────── */}
      <div className="w-full h-px bg-zinc-800">
        {type === "channel" ? (
          <div className="h-full bg-red-500 w-full animate-pulse" />
        ) : (
          <div className="h-full bg-white/60 w-[35%]" />
        )}
      </div>

      {/* ── Info row ───────────────────────────────────────────────── */}
      <div
        className="flex items-center justify-between px-3 py-2 gap-3 cursor-pointer"
        onClick={handleReturnToPlayer}
      >
        <p className="flex-1 truncate text-sm text-white font-medium">
          {miniPlayer.title}
        </p>
        <button
          className="shrink-0 text-zinc-400 hover:text-white transition-colors"
          onClick={(e) => { e.stopPropagation(); handleReturnToPlayer(); }}
          aria-label="Return to full player"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
