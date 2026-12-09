import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { X, Play } from 'lucide-react';
import {
  DEFAULT_AUDITORIUM,
  SeatData,
  getSeatState,
  sortSeatIds,
} from '../../data/cinemaLayout';

interface SeatMapModalProps {
  selectedSeatIds: string[];
  activePovSeatId: string;
  enterTargetSeatId: string;
  onToggleSeat: (seatId: string) => void;
  onFocusPovSeat: (seatId: string) => void;
  onClearSeats: () => void;
  onEnterCinema: () => void;
  onClose: () => void;
}

type ZoneFilter = 'all' | 'front' | 'mid' | 'back';

export const SeatMapModal: React.FC<SeatMapModalProps> = memo(
  ({
    selectedSeatIds,
    activePovSeatId,
    enterTargetSeatId,
    onToggleSeat,
    onFocusPovSeat,
    onClearSeats,
    onEnterCinema,
    onClose,
  }) => {
    const [hoveredSeat, setHoveredSeat] = useState<SeatData | null>(null);
    const [zoneFilter, setZoneFilter] = useState<ZoneFilter>('all');
    const scrollContainerRef = useRef<HTMLDivElement>(null);

    const { rows, seatsByRow, minGridCol, maxGridCol } = DEFAULT_AUDITORIUM;
    const colSpan = Math.max(1, maxGridCol - minGridCol);

    const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);
    const sortedSelected = useMemo(
      () => sortSeatIds(selectedSeatIds),
      [selectedSeatIds]
    );

    const visibleRows = useMemo(() => {
      if (zoneFilter === 'all') return rows;
      const third = Math.ceil(rows.length / 3);
      if (zoneFilter === 'front') return rows.slice(0, third);
      if (zoneFilter === 'mid') return rows.slice(third, third * 2);
      return rows.slice(third * 2);
    }, [rows, zoneFilter]);

    // Center the horizontal seat map on open so phones land directly on center columns
    useEffect(() => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const raf = requestAnimationFrame(() => {
        if (el.scrollWidth > el.clientWidth) {
          el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) / 2);
        }
      });
      return () => cancelAnimationFrame(raf);
    }, []);

    return (
      <div className="sheet-backdrop" onClick={onClose}>
        <div
          className="sheet-panel"
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-label="Choose seats"
        >
          <div className="sheet-handle" aria-hidden="true" />

          <div className="sheet-header">
            <div className="sheet-header-text">
              <h2>Choose Seats</h2>
              <p className="sheet-sub">
                Rows {rows[0]?.label}–{rows[rows.length - 1]?.label} · Tap any seat to select
              </p>
            </div>
            <button
              type="button"
              className="sheet-close"
              onClick={onClose}
              aria-label="Close"
            >
              <X size={18} strokeWidth={1.75} />
            </button>
          </div>

          <div className="sheet-filters" role="tablist" aria-label="Seat sections">
            {(
              [
                { id: 'all', label: 'All Rows' },
                { id: 'front', label: 'Front' },
                { id: 'mid', label: 'Middle' },
                { id: 'back', label: 'Back' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={zoneFilter === tab.id}
                className={`filter-tab ${zoneFilter === tab.id ? 'active' : ''}`}
                onClick={() => setZoneFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Independently scrollable seat map (horizontal & vertical) with sticky row labels */}
          <div
            ref={scrollContainerRef}
            className="sheet-scroll"
            tabIndex={0}
            aria-label="Auditorium seat map"
          >
            <div className="sheet-canvas-inner">
              {/* Screen indicator centered accurately over the full seating grid */}
              <div className="sheet-screen-wrap">
                <div className="sheet-screen-arc">
                  <span>Screen</span>
                </div>
              </div>

              <div className="sheet-rows">
                {visibleRows.map((rowCfg) => {
                  const rowSeats = seatsByRow[rowCfg.label] ?? [];
                  return (
                    <div key={rowCfg.label} className="sheet-row">
                      <span className="sheet-row-label is-left">
                        {rowCfg.label}
                      </span>

                      <div className="sheet-row-track">
                        {rowSeats.map((seat) => {
                          const leftPct =
                            ((seat.gridCol - minGridCol) / colSpan) * 100;
                          const state = getSeatState(seat, selectedSet);
                          const isSelected = state === 'selected';

                          return (
                            <button
                              key={seat.id}
                              type="button"
                              className={[
                                'seat-cell',
                                `is-${state}`,
                                isSelected && seat.id === activePovSeatId
                                  ? 'is-active-pov'
                                  : '',
                              ].join(' ')}
                              style={{ left: `${leftPct}%` }}
                              onClick={() => onToggleSeat(seat.id)}
                              onMouseEnter={() => setHoveredSeat(seat)}
                              onMouseLeave={() => setHoveredSeat(null)}
                              aria-label={`Seat ${seat.id}, ${state}`}
                              aria-pressed={isSelected}
                            >
                              {seat.number}
                            </button>
                          );
                        })}
                      </div>

                      <span className="sheet-row-label is-right">
                        {rowCfg.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Compact Fixed Footer: Selection Strip + Legend + Enter Cinema */}
          <div className="sheet-bottom-area">
            <div className="sheet-selection-strip">
              <span className="selection-count">
                {sortedSelected.length === 0
                  ? 'No seats selected'
                  : `${sortedSelected.length} ${
                      sortedSelected.length === 1 ? 'seat' : 'seats'
                    }`}
              </span>

              {sortedSelected.length > 0 && (
                <div className="selection-chip-list">
                  {sortedSelected.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`selected-id-chip ${
                        id === enterTargetSeatId ? 'is-focused' : ''
                      }`}
                      onClick={() => onFocusPovSeat(id)}
                      title={`Preview camera from seat ${id}`}
                    >
                      {id}
                    </button>
                  ))}
                </div>
              )}

              {sortedSelected.length > 0 && (
                <button
                  type="button"
                  className="sheet-clear-btn"
                  onClick={onClearSeats}
                >
                  Clear
                </button>
              )}
            </div>

            <div className="sheet-footer">
              <div className="sheet-legend">
                <span>
                  <i className="dot dot-available" /> Available
                </span>
                <span>
                  <i className="dot dot-selected" /> Selected
                </span>
                {hoveredSeat && (
                  <span className="sheet-hover-hint">
                    Seat {hoveredSeat.id}
                  </span>
                )}
              </div>

              <button
                type="button"
                className="sheet-primary-btn"
                onClick={() => {
                  onEnterCinema();
                  onClose();
                }}
              >
                <Play size={13} fill="currentColor" strokeWidth={1.5} />
                <span>Enter Cinema · {enterTargetSeatId}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
);
