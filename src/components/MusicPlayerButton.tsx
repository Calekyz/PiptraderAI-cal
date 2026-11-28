import React, { useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, Music2, X } from 'lucide-react';
import { useMusicPlayer } from '../contexts/MusicPlayerContext';

export const MusicPlayerButton: React.FC = () => {
  const { isPlaying, isReady, isBlocked, play, pause, next, prev } = useMusicPlayer();
  const [isExpanded, setIsExpanded] = useState(false);

  const handlePlayPause = () => {
    if (isPlaying) pause();
    else play();
  };

  // ── Collapsed: single glowing icon ────────────────────────────
  if (!isExpanded) {
    return (
      <button
        onClick={() => setIsExpanded(true)}
        title="Open music player"
        className="fixed bottom-4 left-4 z-[100] w-14 h-14 rounded-full relative group shadow-[0_0_16px_rgba(139,92,246,0.45)] hover:shadow-[0_0_24px_rgba(139,92,246,0.75)] transition-shadow duration-300"
      >
        {/* Rotating conic gradient ring (spins only when playing) */}
        <div
          className={`absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,#10b981,#8b5cf6,#ec4899,#f59e0b,#10b981)] ${
            isPlaying ? 'animate-spin' : ''
          }`}
          style={isPlaying ? { animationDuration: '3s' } : undefined}
        />
        {/* Dark inner circle */}
        <div className="absolute inset-[3px] rounded-full bg-[#0d1020] flex items-center justify-center border border-white/5 group-hover:scale-95 transition-transform">
          <Music2 className={`w-5 h-5 ${isPlaying ? 'text-white' : 'text-slate-400'}`} />
        </div>
        {/* Playing indicator */}
        {isPlaying && (
          <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#07080d] animate-pulse" />
        )}
      </button>
    );
  }

  // ── Expanded: full player with controls ───────────────────────
  return (
    <div className="fixed bottom-4 left-4 z-[100] flex items-center gap-1.5 p-1.5 rounded-full bg-[#0d1020]/95 backdrop-blur-md border border-slate-700/60 shadow-xl">
      <button
        onClick={() => setIsExpanded(false)}
        title="Collapse"
        className="p-2 rounded-full hover:bg-slate-700/50 text-slate-400 hover:text-white transition"
      >
        <X className="w-4 h-4" />
      </button>
      <button
        onClick={prev}
        title="Previous track"
        className="p-2 rounded-full hover:bg-slate-700/50 text-slate-300 hover:text-white transition"
      >
        <SkipBack className="w-4 h-4" />
      </button>
      <button
        onClick={handlePlayPause}
        title={isBlocked ? 'Tap to enable music' : isPlaying ? 'Pause' : 'Play'}
        className={`p-2 rounded-full transition ${
          isBlocked
            ? 'bg-amber-500 animate-pulse text-white'
            : 'bg-emerald-500 hover:bg-emerald-400 text-white'
        }`}
      >
        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
      </button>
      <button
        onClick={next}
        title="Next track"
        className="p-2 rounded-full hover:bg-slate-700/50 text-slate-300 hover:text-white transition"
      >
        <SkipForward className="w-4 h-4" />
      </button>
      {!isReady && (
        <span className="text-[10px] text-slate-500 pr-2 flex items-center gap-1">
          <Music2 className="w-3 h-3 animate-pulse" /> loading…
        </span>
      )}
    </div>
  );
};
