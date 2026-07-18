import React from 'react';
import { X, Maximize2, Monitor } from 'lucide-react';
import { Button } from "@/components/ui/button";

export default function FloatingGlass() {
  const miniPlayer = {
    title: "BBC World News",
    type: "channel",
    url: "#"
  };

  const renderBadge = () => {
    switch (miniPlayer.type) {
      case "channel":
        return (
          <div className="flex items-center gap-1.5 px-1.5 py-[2px] rounded bg-red-500/20 text-red-400 text-[9px] font-bold tracking-widest uppercase border border-red-500/30 shadow-[0_0_10px_rgba(239,68,68,0.2)]">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse shadow-[0_0_5px_rgba(239,68,68,0.8)]"></span>
            LIVE
          </div>
        );
      case "movie":
        return (
          <div className="px-1.5 py-[2px] rounded bg-blue-500/20 text-blue-400 text-[9px] font-bold tracking-widest uppercase border border-blue-500/30">
            MOVIE
          </div>
        );
      case "series":
        return (
          <div className="px-1.5 py-[2px] rounded bg-purple-500/20 text-purple-400 text-[9px] font-bold tracking-widest uppercase border border-purple-500/30">
            SERIES
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="w-[300px] rounded-2xl overflow-hidden bg-black/40 backdrop-blur-xl border border-white/10 shadow-2xl shadow-indigo-500/20 flex flex-col pointer-events-auto ring-1 ring-white/5 transition-all hover:border-white/20">
      {/* Video Area */}
      <div className="relative aspect-video bg-[#0a0a0a] group cursor-pointer overflow-hidden">
        {/* Placeholder Icon */}
        <div className="absolute inset-0 flex items-center justify-center opacity-20 transition-opacity group-hover:opacity-10">
          <Monitor className="w-10 h-10 text-white" strokeWidth={1.5} />
        </div>
        
        {/* Hover Maximize Icon */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all scale-95 group-hover:scale-100 duration-300">
          <div className="bg-black/40 p-3 rounded-full backdrop-blur-md border border-white/20 shadow-xl shadow-black/50 text-white hover:bg-white hover:text-black transition-colors">
            <Maximize2 className="w-5 h-5" strokeWidth={2.5} />
          </div>
        </div>

        {/* Gradient Bottom Overlay */}
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/95 via-black/50 to-transparent flex items-end p-3 pointer-events-none">
          <div className="flex flex-col gap-1 w-full">
            <div className="flex items-center gap-2">
              {renderBadge()}
            </div>
            <h3 className="text-white text-sm font-semibold truncate drop-shadow-md tracking-tight">
              {miniPlayer.title}
            </h3>
          </div>
        </div>
      </div>

      {/* Control Bar */}
      <div className="flex items-center justify-between px-3 py-2.5 bg-white/[0.02] border-t border-white/10">
        <span className="text-[11px] font-medium text-white/40 tracking-wider uppercase">
          Now Playing
        </span>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full hover:bg-white/10 text-white/50 hover:text-white transition-colors">
            <X className="h-4 w-4" />
            <span className="sr-only">Close</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
