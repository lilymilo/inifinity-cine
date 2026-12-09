import { useCallback, useEffect, useRef, useState } from 'react';

export const YOUTUBE_TRAILER_ID = 'iUmHyeNfcXo';
export const YOUTUBE_TRAILER_URL = `https://www.youtube.com/watch?v=${YOUTUBE_TRAILER_ID}`;

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  getPlayerState: () => number;
  getIframe: () => HTMLIFrameElement;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    config: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (e: { target: YTPlayerInstance }) => void;
        onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeAPI(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (!ytApiPromise) {
    ytApiPromise = new Promise<YTNamespace>((resolve) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (previous) previous();
        if (window.YT) resolve(window.YT);
      };

      const existing = document.querySelector(
        'script[src="https://www.youtube.com/iframe_api"]'
      );
      if (!existing) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        document.head.appendChild(tag);
      }
    });
  }
  return ytApiPromise;
}

export interface YouTubeController {
  containerRef: (node: HTMLDivElement | null) => void;
  isReady: boolean;
  isPlaying: boolean;
  isMuted: boolean;
  hasStarted: boolean;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  toggleMute: () => void;
}

export function useYouTubePlayer(videoId: string = YOUTUBE_TRAILER_ID): YouTubeController {
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const hostNodeRef = useRef<HTMLDivElement | null>(null);
  const pendingPlayRef = useRef(false);

  const [mountTick, setMountTick] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);

  const containerRef = useCallback((node: HTMLDivElement | null) => {
    if (hostNodeRef.current !== node) {
      hostNodeRef.current = node;
      if (node) {
        setMountTick((t) => t + 1);
      }
    }
  }, []);

  useEffect(() => {
    const host = hostNodeRef.current;
    if (!host) return;

    let cancelled = false;
    let instance: YTPlayerInstance | null = null;

    // Create dedicated inner mount target so React doesn't conflict with YT replacing the node
    host.innerHTML = '';
    const mountEl = document.createElement('div');
    mountEl.style.width = '100%';
    mountEl.style.height = '100%';
    host.appendChild(mountEl);

    loadYouTubeIframeAPI()
      .then((YT) => {
        if (cancelled || !hostNodeRef.current) return;

        instance = new YT.Player(mountEl, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 0,
            controls: 1,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            fs: 1,
            iv_load_policy: 3,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (e) => {
              if (cancelled) return;
              playerRef.current = e.target;
              const iframe = e.target.getIframe();
              if (iframe) {
                iframe.setAttribute(
                  'allow',
                  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen'
                );
                iframe.setAttribute('allowfullscreen', 'true');
                iframe.style.width = '100%';
                iframe.style.height = '100%';
                iframe.style.border = '0';
                iframe.style.display = 'block';
              }
              setIsReady(true);
              setIsMuted(e.target.isMuted());

              if (pendingPlayRef.current) {
                pendingPlayRef.current = false;
                try {
                  e.target.playVideo();
                } catch {
                  // Browser autoplay restriction: user can tap Play manually
                }
              }
            },
            onStateChange: (e) => {
              if (cancelled) return;
              const state = e.data;
              if (state === YT.PlayerState.PLAYING) {
                setIsPlaying(true);
                setHasStarted(true);
              } else if (
                state === YT.PlayerState.PAUSED ||
                state === YT.PlayerState.ENDED
              ) {
                setIsPlaying(false);
              } else if (state === YT.PlayerState.BUFFERING) {
                setHasStarted(true);
              }
            },
          },
        });
      })
      .catch(() => {
        // Silently ignore if script fails offline
      });

    return () => {
      cancelled = true;
      setIsReady(false);
      if (instance) {
        try {
          instance.destroy();
        } catch {
          // Ignore teardown errors
        }
      }
      playerRef.current = null;
    };
  }, [videoId, mountTick]);

  const play = useCallback(() => {
    setHasStarted(true);
    if (playerRef.current) {
      try {
        playerRef.current.playVideo();
      } catch {
        // Fallback: user interacts directly with embedded YouTube player
      }
    } else {
      pendingPlayRef.current = true;
    }
  }, []);

  const pause = useCallback(() => {
    pendingPlayRef.current = false;
    if (playerRef.current) {
      try {
        playerRef.current.pauseVideo();
      } catch {
        // Ignore
      }
    }
  }, []);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pause();
    } else {
      play();
    }
  }, [isPlaying, play, pause]);

  const toggleMute = useCallback(() => {
    if (!playerRef.current) return;
    try {
      if (playerRef.current.isMuted()) {
        playerRef.current.unMute();
        setIsMuted(false);
      } else {
        playerRef.current.mute();
        setIsMuted(true);
      }
    } catch {
      // Ignore
    }
  }, []);

  return {
    containerRef,
    isReady,
    isPlaying,
    isMuted,
    hasStarted,
    play,
    pause,
    togglePlay,
    toggleMute,
  };
}
