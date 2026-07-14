import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import Hls from "hls.js";
import { ArrowLeft, Play, Pause, Volume2, VolumeX, Maximize, Minimize, Loader2 } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { useUpdateProgress } from "@workspace/api-client-react";
import { Button } from "react-day-picker";

export default function PlayerPage() {
  const [location, setLocation] = useLocation();
  const videoRef = useRef<HTMLVideoElement>(null);
  
  const searchParams = new URLSearchParams(window.location.search);
  const url = searchParams.get("url");
  const title = searchParams.get("title") || "Unknown Content";
  const type = searchParams.get("type") as any || "movie"; // channel, movie, episode
  const itemIdStr = searchParams.get("id");
  const itemId = itemIdStr ? parseInt(itemIdStr) : null;

  const [isPlaying, setIsPlaying] = useState(true);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isBuffering, setIsBuffering] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const controlsTimeoutRef = useRef<NodeJS.Timeout>();
  const updateProgressMutation = useUpdateProgress();
  const lastSavedProgressRef = useRef(0);

  // Initialize player
  useEffect(() => {
    if (!url || !videoRef.current) return;

    const video = videoRef.current;
    let hls: Hls | null = null;

    setIsBuffering(true);
    setError(null);

    if (Hls.isSupported() && (url.includes('.m3u8') || url.includes('/hls/'))) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 90
      });
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        video.play().catch(e => console.warn("Auto-play prevented", e));
      });
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          switch (data.type) {
            case Hls.ErrorTypes.NETWORK_ERROR:
              hls?.startLoad();
              break;
            case Hls.ErrorTypes.MEDIA_ERROR:
              hls?.recoverMediaError();
              break;
            default:
              hls?.destroy();
              setError("Fatal playback error occurred.");
              break;
          }
        }
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl') || url.includes('.mp4') || url.includes('.mkv')) {
      video.src = url;
      video.addEventListener('loadedmetadata', () => {
        video.play().catch(e => console.warn("Auto-play prevented", e));
      });
    } else {
      setError("Video format not supported in this browser.");
    }

    return () => {
      if (hls) hls.destroy();
      video.removeAttribute('src');
      video.load();
    };
  }, [url]);

  // Video Event Listeners
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleTimeUpdate = () => {
      setProgress(video.currentTime);
      // Auto-save progress every 10 seconds for VOD
      if (itemId && type !== 'channel' && video.currentTime - lastSavedProgressRef.current > 10) {
        lastSavedProgressRef.current = video.currentTime;
        updateProgressMutation.mutate({
          itemType: type,
          itemId,
          data: {
            positionSeconds: Math.floor(video.currentTime),
            durationSeconds: Math.floor(video.duration || 0)
          }
        });
      }
    };
    const handleDurationChange = () => setDuration(video.duration);
    const handleWaiting = () => setIsBuffering(true);
    const handlePlaying = () => setIsBuffering(false);
    const handleError = () => setError("Failed to load media stream.");

    video.addEventListener('play', handlePlay);
    video.addEventListener('pause', handlePause);
    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('durationchange', handleDurationChange);
    video.addEventListener('waiting', handleWaiting);
    video.addEventListener('playing', handlePlaying);
    video.addEventListener('error', handleError);

    return () => {
      video.removeEventListener('play', handlePlay);
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('durationchange', handleDurationChange);
      video.removeEventListener('waiting', handleWaiting);
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('error', handleError);
    };
  }, [itemId, type]);

  // Save final progress on unmount
  useEffect(() => {
    return () => {
      if (itemId && type !== 'channel' && videoRef.current && videoRef.current.currentTime > 0) {
        updateProgressMutation.mutate({
          itemType: type,
          itemId,
          data: {
            positionSeconds: Math.floor(videoRef.current.currentTime),
            durationSeconds: Math.floor(videoRef.current.duration || 0)
          }
        });
      }
    };
  }, [itemId, type]);

  // Controls auto-hide
  const handleMouseMove = () => {
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      if (isPlaying) setShowControls(false);
    }, 3000);
  };

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!videoRef.current) return;
      switch(e.code) {
        case 'Space': 
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowRight':
          videoRef.current.currentTime += 10;
          break;
        case 'ArrowLeft':
          videoRef.current.currentTime -= 10;
          break;
        case 'Escape':
          if (document.fullscreenElement) document.exitFullscreen();
          break;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const togglePlay = () => {
    if (videoRef.current) {
      if (isPlaying) videoRef.current.pause();
      else videoRef.current.play();
    }
  };

  const handleSeek = (value: number[]) => {
    if (videoRef.current) {
      videoRef.current.currentTime = value[0];
      setProgress(value[0]);
    }
  };

  const handleVolume = (value: number[]) => {
    const newVolume = value[0];
    setVolume(newVolume);
    setIsMuted(newVolume === 0);
    if (videoRef.current) videoRef.current.volume = newVolume;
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
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  const formatTime = (seconds: number) => {
    if (!seconds || isNaN(seconds)) return "00:00";
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const isLive = type === 'channel' || duration === Infinity || isNaN(duration);

  return (
    <div 
      className="fixed inset-0 bg-black z-[100] flex flex-col select-none"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => isPlaying && setShowControls(false)}
      onClick={togglePlay}
    >
      <video
        ref={videoRef}
        className="w-full h-full object-contain"
        autoPlay
        playsInline
      />

      {/* Buffering Indicator */}
      {isBuffering && !error && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <Loader2 className="w-16 h-16 text-primary animate-spin" />
        </div>
      )}

      {/* Error Overlay */}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 z-50">
          <div className="p-6 rounded-xl bg-destructive/20 border border-destructive/50 text-center max-w-md">
            <h3 className="text-xl font-bold text-white mb-2">Playback Error</h3>
            <p className="text-gray-300 mb-6">{error}</p>
            <Button onClick={() => window.history.back()} variant="outline" className="border-white/20 hover:bg-white/10 text-white">
              <ArrowLeft className="w-4 h-4 mr-2" /> Go Back
            </Button>
          </div>
        </div>
      )}

      {/* Controls Overlay */}
      <div 
        className={`absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/60 transition-opacity duration-300 flex flex-col justify-between p-6 ${showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button 
            variant="ghost" 
            size="icon" 
            className="rounded-full bg-black/40 hover:bg-black/60 text-white backdrop-blur-md"
            onClick={() => window.history.back()}
          >
            <ArrowLeft className="w-6 h-6" />
          </Button>
          <div>
            <h2 className="text-xl font-bold text-white drop-shadow-md">{title}</h2>
            {isLive && <span className="text-xs font-bold bg-primary text-white px-2 py-0.5 rounded shadow-[0_0_10px_rgba(225,29,72,0.8)] inline-flex mt-1">LIVE</span>}
          </div>
        </div>

        {/* Bottom Controls */}
        <div className="space-y-4">
          {!isLive && (
            <div className="flex items-center gap-4">
              <span className="text-xs text-white/80 font-medium tabular-nums">{formatTime(progress)}</span>
              <Slider
                value={[progress]}
                max={duration || 100}
                step={1}
                className="flex-1 cursor-pointer [&>span:first-child]:bg-white/30 [&_[role=slider]]:bg-primary [&_[role=slider]]:border-primary [&_[role=slider]]:w-4 [&_[role=slider]]:h-4"
                onValueChange={handleSeek}
              />
              <span className="text-xs text-white/80 font-medium tabular-nums">{formatTime(duration)}</span>
            </div>
          )}

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-6">
              <button 
                onClick={togglePlay}
                className="w-12 h-12 flex items-center justify-center rounded-full bg-primary text-white hover:bg-primary/90 transition-colors shadow-[0_0_15px_rgba(225,29,72,0.5)]"
              >
                {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-1" />}
              </button>
              
              <div className="flex items-center gap-2 group">
                <button onClick={toggleMute} className="text-white hover:text-primary transition-colors">
                  {isMuted || volume === 0 ? <VolumeX className="w-6 h-6" /> : <Volume2 className="w-6 h-6" />}
                </button>
                <div className="w-0 overflow-hidden group-hover:w-24 transition-all duration-300 ease-out">
                  <Slider
                    value={[isMuted ? 0 : volume]}
                    max={1}
                    step={0.01}
                    className="w-24 cursor-pointer [&>span:first-child]:bg-white/30 [&_[role=slider]]:bg-white [&_[role=slider]]:border-white [&_[role=slider]]:w-3 [&_[role=slider]]:h-3"
                    onValueChange={handleVolume}
                  />
                </div>
              </div>
            </div>

            <button 
              onClick={toggleFullscreen}
              className="text-white hover:text-primary transition-colors p-2"
            >
              {isFullscreen ? <Minimize className="w-6 h-6" /> : <Maximize className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
