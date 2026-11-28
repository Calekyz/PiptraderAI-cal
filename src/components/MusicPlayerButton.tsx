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

  // Collapsed: centered icon above bottom nav
  if (!isExpanded) {
    return (
      <button
        onClick={() => setIsExpanded(true)}
        title="Open music player"
        aria-label="Open music player"
        className={`fixed bottom-20 left-1/2 -translate-x-1/2 z-[100] w-14 h-14 rounded-full transition-all hover:scale-110 active:scale-95 flex items-center justify-center border relative ${
          isPlaying
            ? 'bg-red-500 hover:bg-red-400 border-red-300/40 shadow-lg shadow-red-500/50'
            : 'bg-gradient-to-br from-purple-500 to-purple-600 hover:from-purple-400 hover:to-purple-500 border-purple-300/40 shadow-lg shadow-purple-500/50'
        }`}
      >
        <Music2 className={`w-6 h-6 text-white ${isPlaying ? 'animate-pulse' : 'opacity-80'}`} />
        {isPlaying && (
          <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-red-300 border-2 border-[#07080d] animate-pulse" />
        )}
      </button>
    );
  }

  // Expanded: centered pill with controls
  return (
    <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-1.5 p-1.5 rounded-full bg-[#0d1020]/95 backdrop-blur-md border border-slate-700/60 shadow-xl">
      <button
        onClick={() => setIsExpanded(false)}
        title="Collapse"
        className="p-2 rounded-full hover:bg-slate-700/50 text-slate-400 hover:text-white transition"
      >
        <X className="w-4 h-4" />
      </button>
      <button
        onClick={prev}
        title="Previous"
        className="p-2 rounded-full hover:bg-slate-700/50 text-slate-300 hover:text-white transition"
      >
        <SkipBack className="w-4 h-4" />
      </button>
      <button
        onClick={handlePlayPause}
        title={isBlocked ? 'Tap to enable music' : isPlaying ? 'Pause' : 'Play'}
        className={`p-2 rounded-full transition text-white ${
          isBlocked
            ? 'bg-amber-500 animate-pulse'
            : isPlaying
              ? 'bg-red-500 hover:bg-red-400'
              : 'bg-purple-500 hover:bg-purple-400'
        }`}
      >
        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
      </button>
      <button
        onClick={next}
        title="Next"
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
