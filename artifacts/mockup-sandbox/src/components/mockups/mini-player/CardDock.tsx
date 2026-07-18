import React from 'react';
import { Play, X, Maximize2, Tv, Film, List } from 'lucide-react';
import { Button } from "@/components/ui/button";

export default function CardDock() {
  // Static mockup data
  const miniPlayer = {
    title: "Breaking Bad",
    type: "series",
    url: "mock://stream"
  };

  const isChannel = miniPlayer.type === "channel";
  const isMovie = miniPlayer.type === "movie";
  const isSeries = miniPlayer.type === "series";

  return (
    <div className="fixed bottom-4 right-4 w-[300px] z-50">
      <div className="bg-zinc-900 rounded-2xl border border-zinc-700/50 border-t border-t-primary/40 shadow-xl overflow-hidden flex flex-col">
        {/* Video Area */}
        <div className="relative w-full aspect-video bg-black flex items-center justify-center group overflow-hidden">
          {/* Top Gradient Overlay */}
          <div className="absolute top-0 left-0 right-0 h-12 bg-gradient-to-b from-black/80 to-transparent flex items-start px-3 py-2 z-10 pointer-events-none">
            <span className="text-xs text-white/40 font-medium tracking-wide">Vision</span>
          </div>

          {/* Centered Play Icon */}
          <div className="relative z-10 w-14 h-14 rounded-full border border-white/50 bg-white/20 flex items-center justify-center backdrop-blur-sm group-hover:scale-105 group-hover:bg-white/30 transition-all cursor-pointer shadow-[0_0_15px_rgba(255,255,255,0.1)] text-white">
            <Play className="w-6 h-6 ml-1" fill="currentColor" />
          </div>
          
          {/* Subtle background glow */}
          <div className="absolute inset-0 bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
        </div>

        {/* Bottom Info Row */}
        <div className="bg-zinc-800/60 px-3 py-2 backdrop-blur-md border-t border-zinc-700/50 flex items-center gap-3">
          {/* Type Icon */}
          <div className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center shadow-inner ${
            isChannel ? "bg-red-500/20 text-red-400 border border-red-500/20" : 
            isMovie ? "bg-blue-500/20 text-blue-400 border border-blue-500/20" : 
            "bg-purple-500/20 text-purple-400 border border-purple-500/20"
          }`}>
            {isChannel && <Tv className="w-4 h-4" />}
            {isMovie && <Film className="w-4 h-4" />}
            {isSeries && <List className="w-4 h-4" />}
          </div>

          {/* Metadata */}
          <div className="flex-1 min-w-0 flex flex-col justify-center">
            <h3 className="text-sm font-semibold text-white truncate leading-tight">
              {miniPlayer.title}
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5 truncate">
              {isChannel ? "Now Playing" : isMovie ? "Movie" : "Series"}
            </p>
          </div>

          {/* Actions Stacked Vertically */}
          <div className="shrink-0 flex flex-col gap-0.5">
            <Button variant="ghost" size="icon" className="w-7 h-7 rounded-lg hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors">
              <Maximize2 className="w-3.5 h-3.5" />
            </Button>
            <Button variant="ghost" size="icon" className="w-7 h-7 rounded-lg hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors">
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
