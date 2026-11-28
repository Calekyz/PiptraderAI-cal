import React from 'react';
import { Play, Pause, SkipBack, SkipForward, Music2 } from 'lucide-react';
import { useMusicPlayer } from '../contexts/MusicPlayerContext';

export const MusicPlayerButton: React.FC = () => {
  const { isPlaying, isReady, isBlocked, play, pause, next, prev } = useMusicPlayer();

  const handlePlayPause = () => {
    if (isPlaying) pause();
    else play();
  };

  return (
    <div className="fixed bottom-4 left-4 z-[100] flex items-center gap-1.5 p-1.5 rounded-full bg-[#0d1020]/95 backdrop-blur-md border border-slate-700/60 shadow-xl">
      <button onClick={prev} title="Previous" className="p-2 rounded-full hover:bg-slate-700/50 text-slate-300 hover:text-white transition">
        <SkipBack className="w-4 h-4" />
      </button>
      <button
        onClick={handlePlayPause}
        title={isBlocked ? 'Tap to enable music' : isPlaying ? 'Pause' : 'Play'}
        className={`p-2 rounded-full transition ${isBlocked ? 'bg-amber-500 animate-pulse text-white' : 'bg-emerald-500 hover:bg-emerald-400 text-white'}`}
      >
        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
      </button>
      <button onClick={next} title="Next" className="p-2 rounded-full hover:bg-slate-700/50 text-slate-300 hover:text-white transition">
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
