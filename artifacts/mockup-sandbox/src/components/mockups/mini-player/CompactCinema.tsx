import React from "react";
import { X, Maximize2, Tv } from "lucide-react";

interface CompactCinemaProps {
  type?: "channel" | "movie" | "series";
  title?: string;
}

export default function CompactCinema({
  type = "movie",
  title = "Avengers: Endgame",
}: CompactCinemaProps) {
  return (
    <div className="w-[300px] flex flex-col bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden shadow-2xl">
      {/* Video Area (16:9) */}
      <div className="relative w-full aspect-video bg-black flex items-center justify-center group cursor-pointer">
        {/* Placeholder Icon */}
        <Tv className="w-8 h-8 text-zinc-700 opacity-50" />

        {/* Top-Left Badge */}
        <div className="absolute top-2 left-2 flex items-center">
          {type === "channel" ? (
            <span className="flex items-center gap-1.5 px-1.5 py-0.5 rounded-full bg-red-600/90 text-[10px] font-bold text-white uppercase tracking-widest backdrop-blur-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              Live
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded-full bg-zinc-700/90 text-[10px] font-semibold text-white uppercase tracking-widest backdrop-blur-sm">
              {type === "movie" ? "Film" : "Series"}
            </span>
          )}
        </div>

        {/* Top-Right Dismiss Button */}
        <button className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/50 text-white/80 hover:text-white hover:bg-black/80 flex items-center justify-center backdrop-blur-sm transition-colors">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-0.5 bg-zinc-800">
        {type === "channel" ? (
          <div className="h-full bg-red-600 animate-pulse w-full" />
        ) : (
          <div className="h-full bg-white w-[35%]" />
        )}
      </div>

      {/* Info Row */}
      <div className="flex items-center justify-between px-3 py-2 gap-3">
        <div className="flex-1 truncate">
          <h4 className="text-sm text-white font-medium truncate">{title}</h4>
        </div>
        <button className="flex-shrink-0 text-zinc-400 hover:text-white transition-colors">
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
