import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';

type PlaylistItem = { videoId: string; title?: string };

interface MusicPlayerContextType {
  isPlaying: boolean;
  isReady: boolean;
  isBlocked: boolean;
  play: () => void;
  pause: () => void;
  next: () => void;
  prev: () => void;
  attemptAutoplay: () => void;
}

const MusicPlayerContext = createContext<MusicPlayerContextType | null>(null);

function extractVideoId(url: string): string {
  const m = url.match(/(?:youtu\.be\/|v=)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}

const DEFAULT_TRACKS: PlaylistItem[] = [
  { videoId: '1ZYbU82GVz4' },
  { videoId: '4m56SLWoogk' },
  { videoId: 'rtDvIR7N6d8' },
  { videoId: '1Y6GcQVVO9o' },
  { videoId: 'pqK4MPe8gso' },
  { videoId: 'yaie5Uia4k8' },
];

export const MusicPlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const playerRef = useRef<any>(null);
  const pendingPlayRef = useRef(false);
  const [tracks, setTracks] = useState<PlaylistItem[]>(DEFAULT_TRACKS);
  const [index, setIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);

  useEffect(() => {
    fetch('/api/public/music')
      .then((r) => r.json())
      .then((d) => {
        const urls: string[] = [d.track1Url, d.track2Url, d.track3Url, d.track4Url, d.track5Url, d.track6Url].filter(Boolean);
        if (urls.length) {
          setTracks(urls.map((u) => ({ videoId: extractVideoId(u) })));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    document.body.appendChild(tag);
    const init = () => {
      if (!(window as any).YT || !(window as any).YT.Player) return;
      playerRef.current = new (window as any).YT.Player('global-music-player', {
        height: '1', width: '1', videoId: tracks[index]?.videoId,
        playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, modestbranding: 1, rel: 0, playsinline: 1 },
        events: {
          onReady: () => { setIsReady(true); if (pendingPlayRef.current) { pendingPlayRef.current = false; tryPlay(); } },
          onStateChange: (e: any) => {
            if (e.data === 1) setIsPlaying(true);
            if (e.data === 2) setIsPlaying(false);
            if (e.data === 0) setIndex((i) => (i + 1) % tracks.length);
          },
        },
      });
    };
    if ((window as any).YT && (window as any).YT.Player) init();
    else (window as any).onYouTubeIframeAPIReady = init;
    return () => { try { playerRef.current?.destroy?.(); } catch {} };
  }, []);

  useEffect(() => {
    if (!playerRef.current || !tracks[index]) return;
    playerRef.current.loadVideoById(tracks[index].videoId);
    if (isPlaying) playerRef.current.playVideo();
  }, [index, tracks]);

  const tryPlay = useCallback(() => {
    if (!playerRef.current) return;
    try {
      playerRef.current.playVideo();
      setIsPlaying(true);
      setIsBlocked(false);
      localStorage.setItem('music_enabled', 'true');
    } catch { setIsBlocked(true); }
  }, []);

  const play = useCallback(() => {
    if (!isReady) { pendingPlayRef.current = true; return; }
    tryPlay();
  }, [isReady, tryPlay]);

  const pause = useCallback(() => {
    playerRef.current?.pauseVideo?.();
    setIsPlaying(false);
    localStorage.setItem('music_enabled', 'false');
  }, []);

  const next = useCallback(() => setIndex((i) => (i + 1) % tracks.length), [tracks.length]);
  const prev = useCallback(() => setIndex((i) => (i - 1 + tracks.length) % tracks.length), [tracks.length]);
  const attemptAutoplay = useCallback(() => { if (localStorage.getItem('music_enabled') === 'true') play(); }, [play]);

  // Auto-start music on the FIRST click anywhere in the app
  // (login button counts as a user gesture → browser allows play)
  useEffect(() => {
    if (localStorage.getItem('music_enabled') === 'false') return;

    const start = () => {
      if (!playerRef.current) return;
      if (!isReady) {
        pendingPlayRef.current = true;
        return;
      }
      tryPlay();
      // Only stop listening once playback actually started
      if (playerRef.current.getPlayerState?.() === 1) {
        document.removeEventListener('click', start, true);
      }
    };

    document.addEventListener('click', start, true);
    return () => document.removeEventListener('click', start, true);
  }, [isReady, tryPlay]);

  return (
    <MusicPlayerContext.Provider value={{ isPlaying, isReady, isBlocked, play, pause, next, prev, attemptAutoplay }}>
      <div id="global-music-player" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }} />
      {children}
    </MusicPlayerContext.Provider>
  );
};

export function useMusicPlayer() {
  const ctx = useContext(MusicPlayerContext);
  if (!ctx) throw new Error('useMusicPlayer must be used inside MusicPlayerProvider');
  return ctx;
}
