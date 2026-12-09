import React, { memo, useMemo, useState } from 'react';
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
  onToggleSeat: (seatId: string) => void;
  onFocusPovSeat: (seatId: string) => void;
  onClearSeats: () => void;
  onEnterCinema: () => void;
  onClose: () => void;
  isMobile: boolean;
}

type ZoneFilter = 'all' | 'front' | 'mid' | 'back';

export const SeatMapModal: React.FC<SeatMapModalProps> = memo(
  ({
    selectedSeatIds,
    activePovSeatId,
    onToggleSeat,
    onFocusPovSeat,
    onClearSeats,
    onEnterCinema,
    onClose,
    isMobile,
  }) => {
    const [hoveredSeat, setHoveredSeat] = useState<SeatData | null>(null);
    const [zoneFilter, setZoneFilter] = useState<ZoneFilter>('all');

    const { rows, seatsByRow, minGridCol, maxGridCol } = DEFAULT_AUDITORIUM;
    const colSpan = Math.max(1, maxGridCol - minGridCol);

    const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);
    const sortedSelected = useMemo(
      () => sortSeatIds(selectedSeatIds),
      [selectedSeatIds]
    );

    // Dynamically partition rows into Front / Middle / Back thirds based on auditorium size
    const visibleRows = useMemo(() => {
      if (zoneFilter === 'all') return rows;
      const third = Math.ceil(rows.length / 3);
      if (zoneFilter === 'front') return rows.slice(0, third);
      if (zoneFilter === 'mid') return rows.slice(third, third * 2);
      return rows.slice(third * 2);
    }, [rows, zoneFilter]);

    return (
      <div className="sheet-backdrop" onClick={onClose}>
        <div
          className={`sheet-panel ${isMobile ? 'sheet-mobile' : ''}`}
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-label="Choose seats"
        >
          {isMobile && <div className="sheet-handle" />}

          <div className="sheet-header">
            <div>
              <h2>Choose Seats</h2>
              <p className="sheet-sub">
                Tap any available seat across rows {rows[0]?.label}–
                {rows[rows.length - 1]?.label} to select or deselect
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

          <div className="sheet-screen-wrap">
            <div className="sheet-screen-arc">
              <span>Screen</span>
            </div>
          </div>

          <div className="sheet-scroll">
            <div className="sheet-rows">
              {visibleRows.map((rowCfg) => {
                const rowSeats = seatsByRow[rowCfg.label] ?? [];
                return (
                  <div key={rowCfg.label} className="sheet-row">
                    <span className="sheet-row-label">{rowCfg.label}</span>

                    <div className="sheet-row-track">
                      {rowSeats.map((seat) => {
                        const leftPct =
                          ((seat.gridCol - minGridCol) / colSpan) * 100;
                        const state = getSeatState(seat, selectedSet);
                        const isOccupied = state === 'occupied';
                        const isSelected = state === 'selected';

                        return (
                          <button
                            key={seat.id}
                            type="button"
                            disabled={isOccupied}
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

                    <span className="sheet-row-label">{rowCfg.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Seat Chips Summary */}
          <div className="sheet-selection-strip">
            <div className="selection-summary-left">
              <span className="selection-count">
                {sortedSelected.length === 0
                  ? 'No seats selected'
                  : `${sortedSelected.length} ${
                      sortedSelected.length === 1 ? 'seat' : 'seats'
                    } selected`}
              </span>
              {sortedSelected.length > 0 && (
                <div className="selection-chip-list">
                  {sortedSelected.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`selected-id-chip ${
                        id === activePovSeatId ? 'is-focused' : ''
                      }`}
                      onClick={() => onFocusPovSeat(id)}
                      title={`Preview camera from seat ${id}`}
                    >
                      {id}
                    </button>
                  ))}
                </div>
              )}
            </div>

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
              <span>
                <i className="dot dot-occupied" /> Occupied
              </span>
              {hoveredSeat && (
                <span className="sheet-hover-hint">
                  Seat {hoveredSeat.id} ·{' '}
                  {hoveredSeat.status === 'occupied'
                    ? 'Occupied'
                    : selectedSet.has(hoveredSeat.id)
                      ? 'Selected'
                      : 'Available'}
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
              <span>
                {sortedSelected.length > 0
                  ? `Enter Cinema (${activePovSeatId})`
                  : 'Enter Cinema'}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }
);
