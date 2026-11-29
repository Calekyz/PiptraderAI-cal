import React, { useState, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Play, Pause, SkipBack, SkipForward, Music2, X } from 'lucide-react';
import { useMusicPlayer } from '../contexts/MusicPlayerContext';

/**
 * Music player button.
 *
 * Renders into #music-header-slot (rendered by BotDashboard) when it exists —
 * inline in the header next to StatusPill. Falls back to the fixed bottom-center
 * floating button on pages without that slot (landing, login, signup, etc.).
 *
 * The button itself stays mounted inside MusicPlayerProvider + MusicErrorBoundary
 * in App.tsx, so a crash of the provider cannot take down the dashboard — only
 * the button (or slot content) disappears.
 */
export const MusicPlayerButton: React.FC = () => {
  const { isPlaying, isReady, isBlocked, play, pause, next, prev } = useMusicPlayer();
  const [isExpanded, setIsExpanded] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  // Find the header slot; watch for it appearing/disappearing as BotDashboard
  // mounts/unmounts. useLayoutEffect ensures the re-render (from setSlot) lands
  // before paint — no visible flash between fixed and header positions.
  useLayoutEffect(() => {
    const find = () => {
      const el = document.getElementById('music-header-slot');
      setSlot((prev) => (prev === el ? prev : el));
    };
    find();
    const obs = new MutationObserver(find);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);

  const handlePlayPause = () => {
    if (isPlaying) pause();
    else play();
  };

  const inHeader = !!slot;

  const buttonSize = inHeader ? 'w-9 h-9' : 'w-14 h-14';
  const iconSize   = inHeader ? 'w-4 h-4' : 'w-6 h-6';

  const buttonClasses = `${buttonSize} rounded-full transition-all hover:scale-110 active:scale-95 flex items-center justify-center border relative ${
    isPlaying
      ? 'bg-red-500 hover:bg-red-400 border-red-300/40 shadow-lg shadow-red-500/50'
      : 'bg-gradient-to-br from-purple-500 to-purple-600 hover:from-purple-400 hover:to-purple-500 border-purple-300/40 shadow-lg shadow-purple-500/50'
  }`;

  const collapsedButton = (
    <button
      type="button"
      onClick={() => setIsExpanded((e) => !e)}
      title={isExpanded ? 'Collapse music player' : 'Open music player'}
      aria-label="Music player"
      className={buttonClasses}
    >
      <Music2 className={`${iconSize} text-white ${isPlaying ? 'animate-pulse' : 'opacity-80'}`} />
      {isPlaying && (
        <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-red-300 border-2 border-[#07080d] animate-pulse" />
      )}
    </button>
  );

  const pillContent = (
    <>
      <button
        type="button"
        onClick={() => setIsExpanded(false)}
        title="Collapse"
        className="p-2 rounded-full hover:bg-slate-700/50 text-slate-400 hover:text-white transition"
      >
        <X className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={prev}
        title="Previous"
        className="p-2 rounded-full hover:bg-slate-700/50 text-slate-300 hover:text-white transition"
      >
        <SkipBack className="w-4 h-4" />
      </button>
      <button
        type="button"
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
        type="button"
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
    </>
  );

  // ── Header mode: inline button + absolute popover pill below it ──
  if (inHeader) {
    return createPortal(
      <div className="relative">
        {collapsedButton}
        {isExpanded && (
          <div className="absolute right-0 top-full mt-2 z-[100] flex items-center gap-1.5 p-1.5 rounded-full bg-[#0d1020]/95 backdrop-blur-md border border-slate-700/60 shadow-xl">
            {pillContent}
          </div>
        )}
      </div>,
      slot,
    );
  }

  // ── Fixed mode: original bottom-center floating button / pill ──
  if (!isExpanded) {
    return (
      <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[100]">
        {collapsedButton}
      </div>
    );
  }

  return (
    <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-1.5 p-1.5 rounded-full bg-[#0d1020]/95 backdrop-blur-md border border-slate-700/60 shadow-xl">
      {pillContent}
    </div>
  );
};
