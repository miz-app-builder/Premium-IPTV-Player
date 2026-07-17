import React, { createContext, useContext, useState } from "react";

export interface MiniPlayerState {
  url: string;
  title: string;
  type: string;
  id?: number;
  fromPage?: string;
}

interface MiniPlayerContextType {
  miniPlayer: MiniPlayerState | null;
  setMiniPlayer: (state: MiniPlayerState | null) => void;
  dismissMiniPlayer: () => void;
}

const MiniPlayerContext = createContext<MiniPlayerContextType | undefined>(undefined);

export function MiniPlayerProvider({ children }: { children: React.ReactNode }) {
  const [miniPlayer, setMiniPlayer] = useState<MiniPlayerState | null>(null);

  const dismissMiniPlayer = () => setMiniPlayer(null);

  return (
    <MiniPlayerContext.Provider value={{ miniPlayer, setMiniPlayer, dismissMiniPlayer }}>
      {children}
    </MiniPlayerContext.Provider>
  );
}

export function useMiniPlayer() {
  const context = useContext(MiniPlayerContext);
  if (context === undefined) {
    throw new Error("useMiniPlayer must be used within a MiniPlayerProvider");
  }
  return context;
}
