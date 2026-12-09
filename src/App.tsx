import React, {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Lightbulb,
  RotateCcw,
  Lock,
  Unlock,
  Armchair,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  DEFAULT_SEAT_ID,
  ROW_ORDER,
  SEAT_MAP,
  SEATS_BY_ROW,
  findClosestSeatInRow,
  sortSeatIds,
} from './data/cinemaLayout';
import { useDeviceProfile, useQualitySettings } from './hooks/useDeviceProfile';
import { useYouTubePlayer, YOUTUBE_TRAILER_ID } from './hooks/useYouTubePlayer';

const CinemaCanvas = lazy(() => import('./components/scene/CinemaCanvas'));
const SeatMapModal = lazy(() =>
  import('./components/ui/SeatMapModal').then((m) => ({
    default: m.SeatMapModal,
  }))
);

export function App() {
  const device = useDeviceProfile();
  const quality = useQualitySettings(device.recommendedPreset, device);
  const youtube = useYouTubePlayer(YOUTUBE_TRAILER_ID);
  const appShellRef = useRef<HTMLDivElement>(null);

  // Unified multi-seat selection state shared by 3D auditorium & 2D seat map
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([
    DEFAULT_SEAT_ID,
  ]);
  const [activePovSeatId, setActivePovSeatId] =
    useState<string>(DEFAULT_SEAT_ID);

  const [cinemaMode, setCinemaMode] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'pov' | 'overview'>('overview');
  const [houseLights, setHouseLights] = useState<boolean>(true);
  const [showSeatMap, setShowSeatMap] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('seats') === 'open'
      : false
  );
  const [hideHud, setHideHud] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [mobileLookLocked, setMobileLookLocked] = useState<boolean>(true);

  const sortedSelectedIds = useMemo(
    () => sortSeatIds(selectedSeatIds),
    [selectedSeatIds]
  );

  // Guaranteed synchronized target seat between selected seats, POV indicator, and Enter Cinema CTA
  const enterTargetSeatId = useMemo(() => {
    if (selectedSeatIds.length === 0) return activePovSeatId;
    if (selectedSeatIds.includes(activePovSeatId)) return activePovSeatId;
    return sortedSelectedIds[0] ?? activePovSeatId;
  }, [selectedSeatIds, activePovSeatId, sortedSelectedIds]);

  const activePovSeat = useMemo(
    () => SEAT_MAP.get(activePovSeatId) ?? SEAT_MAP.get(DEFAULT_SEAT_ID)!,
    [activePovSeatId]
  );

  const lookLocked = device.isTouch && cinemaMode && mobileLookLocked;
  const allowScreenPointer =
    viewMode === 'pov' &&
    !showSeatMap &&
    (lookLocked || !device.isTouch || !youtube.hasStarted);

  // Format concise summary of selected seat IDs + count for the top-right pill
  const seatSummaryLabel = useMemo(() => {
    const n = sortedSelectedIds.length;
    if (n === 0) return 'Choose Seats';
    if (n === 1) return `1 Seat · ${sortedSelectedIds[0]}`;
    const maxShow = device.width < 400 ? 1 : device.isMobile ? 2 : 3;
    const preview = sortedSelectedIds.slice(0, maxShow).join(', ');
    const extra = n - maxShow;
    return `${n} Seats · ${preview}${extra > 0 ? ` +${extra}` : ''}`;
  }, [sortedSelectedIds, device.isMobile, device.width]);

  useEffect(() => {
    const onFsChange = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element })
          .webkitFullscreenElement;
      setIsFullscreen(Boolean(fsEl));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  /**
   * Toggle any seat between Selected and Available.
   * Shared identically between 3D auditorium clicks and 2D seat map clicks.
   */
  const handleToggleSeat = useCallback((seatId: string) => {
    if (!SEAT_MAP.has(seatId)) return;

    setSelectedSeatIds((prev) => {
      const exists = prev.includes(seatId);
      if (exists) {
        const next = prev.filter((id) => id !== seatId);
        if (next.length > 0) {
          setActivePovSeatId((curr) =>
            curr === seatId ? next[next.length - 1] : curr
          );
        }
        return next;
      }
      setActivePovSeatId(seatId);
      return [...prev, seatId];
    });
  }, []);

  const handleFocusPovSeat = useCallback((seatId: string) => {
    if (!SEAT_MAP.has(seatId)) return;
    setActivePovSeatId(seatId);
  }, []);

  const handleClearSeats = useCallback(() => {
    setSelectedSeatIds([]);
  }, []);

  const handleEnterCinema = useCallback(() => {
    setActivePovSeatId(enterTargetSeatId);
    setHouseLights(false);
    setCinemaMode(true);
    setViewMode('pov');
    setHideHud(false);
    if (device.isTouch) {
      setMobileLookLocked(true);
    }
    youtube.play();
  }, [device.isTouch, youtube, enterTargetSeatId]);

  const handleExitCinema = useCallback(() => {
    youtube.pause();
    setCinemaMode(false);
    setHouseLights(true);
    setViewMode('overview');
    setHideHud(false);
    setResetSignal((n) => n + 1);

    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void>;
    };
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (doc.webkitExitFullscreen) {
      doc.webkitExitFullscreen().catch(() => {});
    }
    try {
      const orient = screen.orientation as ScreenOrientation & {
        unlock?: () => void;
      };
      orient?.unlock?.();
    } catch {
      // Ignore
    }
  }, [youtube]);

  const handleToggleFullscreen = useCallback(async () => {
    const el = appShellRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> })
      | null;
    const doc = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => Promise<void>;
    };

    try {
      if (!document.fullscreenElement && !doc.webkitFullscreenElement) {
        if (el?.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el?.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
        if (device.isMobile) {
          try {
            const orient = screen.orientation as ScreenOrientation & {
              lock?: (mode: string) => Promise<void>;
            };
            await orient?.lock?.('landscape');
          } catch {
            // Ignore on iOS Safari / restricted browsers
          }
        }
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      }
    } catch {
      // Ignore
    }
  }, [device.isMobile]);

  // Step across ALL rows (M -> A or A -> M), keeping single-seat selection synchronized
  const handleStepRow = useCallback(
    (delta: -1 | 1) => {
      const idx = ROW_ORDER.indexOf(activePovSeat.row);
      const nextIdx = idx + delta;
      if (nextIdx >= 0 && nextIdx < ROW_ORDER.length) {
        const targetSeat = findClosestSeatInRow(
          ROW_ORDER[nextIdx],
          activePovSeat.x
        );
        setActivePovSeatId(targetSeat.id);
        setSelectedSeatIds((prev) =>
          prev.length <= 1 ? [targetSeat.id] : prev
        );
      }
    },
    [activePovSeat]
  );

  // Step POV preview left/right across seats in the current row
  const handleStepSeatInRow = useCallback(
    (direction: -1 | 1) => {
      const rowSeats = SEATS_BY_ROW[activePovSeat.row] ?? [];
      const currentIndex = rowSeats.findIndex((s) => s.id === activePovSeat.id);
      const nextIndex = currentIndex + direction;
      if (nextIndex >= 0 && nextIndex < rowSeats.length) {
        setActivePovSeatId(rowSeats[nextIndex].id);
      }
    },
    [activePovSeat]
  );

  // Cycle POV across the user's selected seats when multiple seats are selected
  const handleCycleSelectedPov = useCallback(
    (delta: -1 | 1) => {
      if (sortedSelectedIds.length <= 1) {
        handleStepRow(delta);
        return;
      }
      const idx = sortedSelectedIds.indexOf(activePovSeatId);
      const nextIdx =
        idx === -1
          ? 0
          : (idx + delta + sortedSelectedIds.length) % sortedSelectedIds.length;
      setActivePovSeatId(sortedSelectedIds[nextIdx]);
    },
    [sortedSelectedIds, activePovSeatId, handleStepRow]
  );

  const handleResetCamera = useCallback(() => {
    setResetSignal((n) => n + 1);
  }, []);

  const handleManualPlay = useCallback(() => {
    if (!cinemaMode) {
      handleEnterCinema();
    } else {
      youtube.play();
    }
  }, [cinemaMode, handleEnterCinema, youtube]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'r') handleResetCamera();
      else if (key === 'v' && !cinemaMode) {
        setViewMode((m) => (m === 'pov' ? 'overview' : 'pov'));
      } else if (key === 'm') setShowSeatMap((s) => !s);
      else if (key === 'h') setHideHud((h) => !h);
      else if (key === ' ') {
        e.preventDefault();
        youtube.togglePlay();
      } else if (e.key === 'ArrowLeft') handleStepSeatInRow(-1);
      else if (e.key === 'ArrowRight') handleStepSeatInRow(1);
      else if (e.key === 'ArrowUp') handleStepRow(-1);
      else if (e.key === 'ArrowDown') handleStepRow(1);
      else if (e.key === 'Escape') {
        if (showSeatMap) {
          setShowSeatMap(false);
        } else if (cinemaMode) {
          handleExitCinema();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleResetCamera,
    handleStepSeatInRow,
    handleStepRow,
    handleExitCinema,
    cinemaMode,
    showSeatMap,
    youtube,
  ]);

  const rowIdx = ROW_ORDER.indexOf(activePovSeat.row);
  const canStepForward = rowIdx > 0;
  const canStepBack = rowIdx < ROW_ORDER.length - 1;

  return (
    <div
      ref={appShellRef}
      className={`app-shell ${cinemaMode ? 'is-cinema-mode' : ''} ${
        device.isMobile ? 'is-mobile' : ''
      } ${device.isPortrait ? 'is-portrait' : 'is-landscape'}`}
    >
      {/* 3D Cinema Auditorium */}
      <Suspense
        fallback={
          <div className="cinema-loader">
            <div className="loader-spinner" />
          </div>
        }
      >
        <CinemaCanvas
          activePovSeat={activePovSeat}
          selectedSeatIds={selectedSeatIds}
          onToggleSeat={handleToggleSeat}
          viewMode={viewMode}
          cinemaMode={cinemaMode}
          houseLights={houseLights}
          lookLocked={lookLocked}
          allowScreenPointer={allowScreenPointer}
          resetSignal={resetSignal}
          device={device}
          quality={quality}
          youtube={youtube}
          onManualPlay={handleManualPlay}
        />
      </Suspense>

      {/* Quiet Editorial Cinema Interface */}
      {!hideHud ? (
        <>
          <header className={`hud-top ${cinemaMode ? 'is-cinema' : ''}`}>
            <div className="cinema-wordmark">
              <h1>Cinépolis Ekalokasari</h1>
              {!cinemaMode && <p>Avengers: Doomsday</p>}
            </div>

            <button
              type="button"
              className="seat-chip-btn"
              onClick={() => setShowSeatMap(true)}
              aria-label={`Selected seats: ${seatSummaryLabel}. Open seat map`}
            >
              <Armchair size={14} strokeWidth={1.75} />
              <span>{seatSummaryLabel}</span>
            </button>
          </header>

          <footer className="hud-bottom">
            {cinemaMode ? (
              <div className="cinema-bar">
                <button
                  type="button"
                  className="bar-action primary-play"
                  onClick={youtube.togglePlay}
                  aria-label={youtube.isPlaying ? 'Pause' : 'Play'}
                >
                  {youtube.isPlaying ? (
                    <Pause size={16} strokeWidth={2} />
                  ) : (
                    <Play size={16} fill="currentColor" strokeWidth={1.5} />
                  )}
                  <span>{youtube.isPlaying ? 'Pause' : 'Play'}</span>
                </button>

                <button
                  type="button"
                  className="bar-icon"
                  onClick={youtube.toggleMute}
                  aria-label={youtube.isMuted ? 'Unmute' : 'Mute'}
                >
                  {youtube.isMuted ? (
                    <VolumeX size={16} strokeWidth={1.75} />
                  ) : (
                    <Volume2 size={16} strokeWidth={1.75} />
                  )}
                </button>

                <span className="bar-sep" />

                {/* Switch POV across selected seats (or all rows) */}
                <div className="row-stepper">
                  <button
                    type="button"
                    className="bar-icon"
                    onClick={() => handleCycleSelectedPov(-1)}
                    aria-label="Previous seat"
                  >
                    <ChevronLeft size={16} strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    className="bar-text-btn stepper-label"
                    onClick={() => setShowSeatMap(true)}
                  >
                    {activePovSeat.id}
                  </button>
                  <button
                    type="button"
                    className="bar-icon"
                    onClick={() => handleCycleSelectedPov(1)}
                    aria-label="Next seat"
                  >
                    <ChevronRight size={16} strokeWidth={1.75} />
                  </button>
                </div>

                <span className="bar-sep" />

                <button
                  type="button"
                  className="bar-icon"
                  onClick={handleToggleFullscreen}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                >
                  {isFullscreen ? (
                    <Minimize size={16} strokeWidth={1.75} />
                  ) : (
                    <Maximize size={16} strokeWidth={1.75} />
                  )}
                </button>

                {device.isTouch && (
                  <button
                    type="button"
                    className={`bar-icon ${!mobileLookLocked ? 'is-active' : ''}`}
                    onClick={() => setMobileLookLocked((l) => !l)}
                    aria-label={
                      mobileLookLocked ? 'Unlock camera look' : 'Lock camera look'
                    }
                  >
                    {mobileLookLocked ? (
                      <Lock size={15} strokeWidth={1.75} />
                    ) : (
                      <Unlock size={15} strokeWidth={1.75} />
                    )}
                  </button>
                )}

                <span className="bar-sep" />

                <button
                  type="button"
                  className="bar-exit"
                  onClick={handleExitCinema}
                >
                  Exit
                </button>
              </div>
            ) : (
              <div className="lobby-controls">
                <button
                  type="button"
                  className="enter-cinema-cta"
                  onClick={handleEnterCinema}
                >
                  <Play size={15} fill="currentColor" strokeWidth={1.5} />
                  <span>Enter Cinema · {enterTargetSeatId}</span>
                </button>

                <div className="cinema-bar">
                  <div className="view-switch" role="group" aria-label="View mode">
                    <button
                      type="button"
                      className={`view-tab ${viewMode === 'overview' ? 'active' : ''}`}
                      onClick={() => setViewMode('overview')}
                    >
                      Auditorium
                    </button>
                    <button
                      type="button"
                      className={`view-tab ${viewMode === 'pov' ? 'active' : ''}`}
                      onClick={() => setViewMode('pov')}
                    >
                      Seat View
                    </button>
                  </div>

                  <span className="bar-sep" />

                  {/* All-Row Stepper (supports all rows M through A) */}
                  <div className="row-stepper" aria-label="Step across all rows">
                    <button
                      type="button"
                      className="bar-icon"
                      disabled={!canStepForward}
                      onClick={() => handleStepRow(-1)}
                      aria-label="Move one row closer to screen"
                    >
                      <ChevronLeft size={16} strokeWidth={1.75} />
                    </button>
                    <span className="stepper-label">Row {activePovSeat.row}</span>
                    <button
                      type="button"
                      className="bar-icon"
                      disabled={!canStepBack}
                      onClick={() => handleStepRow(1)}
                      aria-label="Move one row further from screen"
                    >
                      <ChevronRight size={16} strokeWidth={1.75} />
                    </button>
                  </div>

                  <span className="bar-sep" />

                  <button
                    type="button"
                    className="bar-text-btn"
                    onClick={() => setShowSeatMap(true)}
                  >
                    {sortedSelectedIds.length > 0
                      ? `Seats (${sortedSelectedIds.length})`
                      : 'Seats'}
                  </button>

                  <button
                    type="button"
                    className={`bar-icon ${houseLights ? 'is-active' : ''}`}
                    onClick={() => setHouseLights((v) => !v)}
                    aria-label="Toggle auditorium lights"
                  >
                    <Lightbulb size={15} strokeWidth={1.75} />
                  </button>

                  <button
                    type="button"
                    className="bar-icon"
                    onClick={handleResetCamera}
                    aria-label="Reset camera view"
                  >
                    <RotateCcw size={15} strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            )}
          </footer>
        </>
      ) : (
        <button
          type="button"
          className="restore-pill"
          onClick={() => setHideHud(false)}
        >
          Show Controls
        </button>
      )}

      {showSeatMap && (
        <Suspense fallback={null}>
          <SeatMapModal
            selectedSeatIds={selectedSeatIds}
            activePovSeatId={activePovSeatId}
            enterTargetSeatId={enterTargetSeatId}
            onToggleSeat={handleToggleSeat}
            onFocusPovSeat={handleFocusPovSeat}
            onClearSeats={handleClearSeats}
            onEnterCinema={handleEnterCinema}
            onClose={() => setShowSeatMap(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
