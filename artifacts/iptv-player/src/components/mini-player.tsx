import React, { useEffect, useRef } from "react";
import { useLocation } from "wouter";
import Hls from "hls.js";
import { X, Maximize2 } from "lucide-react";
import { useMiniPlayer } from "@/contexts/mini-player-context";
import { cn } from "@/lib/utils";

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
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
      });
      hls.loadSource(miniPlayer.url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, tryPlay);
    } else {
      video.src = miniPlayer.url;
      video.load();
      video.addEventListener("loadedmetadata", tryPlay, { once: true });
    }

    return () => {
      if (hls) {
        hls.destroy();
      }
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

  return (
    <div 
      className="fixed bottom-[80px] md:bottom-6 right-4 md:right-6 z-[9999] flex flex-col overflow-hidden rounded-xl shadow-2xl transition-all duration-300 animate-in fade-in slide-in-from-bottom-5"
      style={{
        backgroundColor: "#111",
        width: "clamp(200px, 100vw - 32px, 300px)", // 300px desktop, max width for mobile
        border: "1px solid rgba(255,255,255,0.1)",
      }}
    >
      <div className="relative group cursor-pointer aspect-video bg-black" onClick={handleReturnToPlayer}>
        <video
          ref={videoRef}
          className="w-full h-full object-contain pointer-events-none"
          muted
          autoPlay
          playsInline
        />
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          <Maximize2 className="w-8 h-8 text-white" />
        </div>
      </div>
      
      <div className="flex items-center justify-between p-3 gap-2">
        <div 
          className="flex-1 truncate text-sm font-medium text-white cursor-pointer"
          onClick={handleReturnToPlayer}
        >
          {miniPlayer.title}
        </div>
        <button 
          onClick={(e) => {
            e.stopPropagation();
            dismissMiniPlayer();
          }}
          className="shrink-0 p-1 rounded-full hover:bg-white/20 text-white/70 hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
