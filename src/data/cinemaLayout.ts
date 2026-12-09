import * as THREE from 'three';

export type SeatState = 'available' | 'selected';

export interface RowBlockConfig {
  /** Number of seats in this contiguous horizontal block */
  count: number;
  /** Starting grid column relative to auditorium centerline (0 = screen center) */
  startCol: number;
  /** Section identifier */
  section: 'main' | 'left-wing' | 'right-wing';
}

export interface RowLayoutConfig {
  label: string;
  floorY: number;
  blocks: RowBlockConfig[];
}

export interface AuditoriumLayoutConfig {
  cinemaName: string;
  city: string;
  movieTitle: string;
  format: string;
  dimensionsEstimated: boolean;

  roomWidthM: number;
  roomDepthM: number;
  frontCeilingHeightM: number;
  backCeilingHeightM: number;

  screenWidthM: number;
  screenHeightM: number;
  screenBottomY: number;
  screenCenterY: number;
  screenZ: number;
  screenCurveSagittaM: number;

  seatPitchX: number;
  rowSpacingZ: number;
  frontRowDistanceZ: number;
  seatedEyeHeightM: number;
  seatBackHeightM: number;
  viewerHeadHeightM: number;

  /** Ordered front (nearest screen) to back (highest) */
  rows: RowLayoutConfig[];
}

export interface SeatData {
  id: string; // e.g. "C13", "F8", "A24"
  row: string;
  rowIndex: number; // 0 = frontmost row
  number: number; // Sequential 1..N
  section: 'main' | 'left-wing' | 'right-wing';
  gridCol: number; // Relative to auditorium centerline (0 = screen center)
  x: number;
  floorY: number;
  eyeY: number;
  z: number;
}

export interface RowSummary {
  label: string;
  rowIndex: number;
  seatCount: number;
  floorY: number;
  z: number;
  hasLeftWing: boolean;
}

export interface GeneratedAuditorium {
  config: AuditoriumLayoutConfig;
  rowOrder: string[];
  rows: RowSummary[];
  seats: SeatData[];
  seatMap: Map<string, SeatData>;
  seatsByRow: Record<string, SeatData[]>;
  minGridCol: number;
  maxGridCol: number;
}

/**
 * Default Cinépolis Lippo Plaza Ekalokasari 12-row (276-seat) auditorium configuration.
 * Every seat across rows A through M is freely selectable for simulation.
 */
export const CINEPOLIS_EKALOKASARI_CONFIG: AuditoriumLayoutConfig = {
  cinemaName: 'Cinépolis Lippo Plaza Ekalokasari',
  city: 'Bogor',
  movieTitle: 'Avengers: Doomsday',
  format: 'Infinity Vision',
  dimensionsEstimated: true,

  roomWidthM: 17.6,
  roomDepthM: 17.8,
  frontCeilingHeightM: 9.8,
  backCeilingHeightM: 9.0,

  screenWidthM: 14.2,
  screenHeightM: 6.4,
  screenBottomY: 1.65,
  screenCenterY: 1.65 + 6.4 / 2,
  screenZ: 0.0,
  screenCurveSagittaM: 0.48,

  seatPitchX: 0.56,
  rowSpacingZ: 1.05,
  frontRowDistanceZ: 4.2,
  seatedEyeHeightM: 1.18,
  seatBackHeightM: 1.04,
  viewerHeadHeightM: 1.24,

  rows: [
    // Front 8 rows (M -> E): 22 seats each, right of left walkway
    { label: 'M', floorY: 0.0, blocks: [{ count: 22, startCol: -9.2, section: 'main' }] },
    { label: 'L', floorY: 0.22, blocks: [{ count: 22, startCol: -9.2, section: 'main' }] },
    { label: 'K', floorY: 0.48, blocks: [{ count: 22, startCol: -9.2, section: 'main' }] },
    { label: 'J', floorY: 0.8, blocks: [{ count: 22, startCol: -9.2, section: 'main' }] },
    { label: 'H', floorY: 1.16, blocks: [{ count: 22, startCol: -9.2, section: 'main' }] },
    { label: 'G', floorY: 1.54, blocks: [{ count: 22, startCol: -9.2, section: 'main' }] },
    { label: 'F', floorY: 1.94, blocks: [{ count: 22, startCol: -9.2, section: 'main' }] },
    { label: 'E', floorY: 2.36, blocks: [{ count: 22, startCol: -9.2, section: 'main' }] },
    // Upper 3 rows (D -> B): 2-seat left wing + stairwell aisle + 22-seat main block
    {
      label: 'D',
      floorY: 2.78,
      blocks: [
        { count: 2, startCol: -12.35, section: 'left-wing' },
        { count: 22, startCol: -8.65, section: 'main' },
      ],
    },
    {
      label: 'C',
      floorY: 3.2,
      blocks: [
        { count: 2, startCol: -12.35, section: 'left-wing' },
        { count: 22, startCol: -8.65, section: 'main' },
      ],
    },
    {
      label: 'B',
      floorY: 3.62,
      blocks: [
        { count: 2, startCol: -12.35, section: 'left-wing' },
        { count: 22, startCol: -8.65, section: 'main' },
      ],
    },
    // Back row (A): 28 continuous seats spanning full auditorium width
    { label: 'A', floorY: 4.04, blocks: [{ count: 28, startCol: -13.5, section: 'main' }] },
  ],
};

/**
 * Dynamically generates all rows, seats, spatial coordinates, and lookup tables
 * from any AuditoriumLayoutConfig.
 */
export function generateAuditoriumLayout(
  config: AuditoriumLayoutConfig
): GeneratedAuditorium {
  const seats: SeatData[] = [];
  const rows: RowSummary[] = [];
  const seatsByRow: Record<string, SeatData[]> = {};
  const rowOrder: string[] = [];

  let minGridCol = Infinity;
  let maxGridCol = -Infinity;

  config.rows.forEach((rowCfg, rowIndex) => {
    const z = config.frontRowDistanceZ + rowIndex * config.rowSpacingZ;
    const totalSeatsInRow = rowCfg.blocks.reduce((sum, b) => sum + b.count, 0);
    const hasLeftWing = rowCfg.blocks.some((b) => b.section === 'left-wing');

    rowOrder.push(rowCfg.label);
    rows.push({
      label: rowCfg.label,
      rowIndex,
      seatCount: totalSeatsInRow,
      floorY: rowCfg.floorY,
      z,
      hasLeftWing,
    });

    const rowSeats: SeatData[] = [];
    let currentSeatNumber = totalSeatsInRow;

    for (const block of rowCfg.blocks) {
      for (let i = 0; i < block.count; i++) {
        const number = currentSeatNumber--;
        const gridCol = block.startCol + i;
        if (gridCol < minGridCol) minGridCol = gridCol;
        if (gridCol > maxGridCol) maxGridCol = gridCol;

        const id = `${rowCfg.label}${number}`;
        const seat: SeatData = {
          id,
          row: rowCfg.label,
          rowIndex,
          number,
          section: block.section,
          gridCol,
          x: gridCol * config.seatPitchX,
          floorY: rowCfg.floorY,
          eyeY: rowCfg.floorY + config.seatedEyeHeightM,
          z,
        };
        seats.push(seat);
        rowSeats.push(seat);
      }
    }

    seatsByRow[rowCfg.label] = rowSeats;
  });

  const seatMap = new Map(seats.map((s) => [s.id, s]));

  return {
    config,
    rowOrder,
    rows,
    seats,
    seatMap,
    seatsByRow,
    minGridCol,
    maxGridCol,
  };
}

export const DEFAULT_AUDITORIUM = generateAuditoriumLayout(
  CINEPOLIS_EKALOKASARI_CONFIG
);

export const AUDITORIUM_SPECS = DEFAULT_AUDITORIUM.config;
export const ROW_ORDER = DEFAULT_AUDITORIUM.rowOrder;
export const ROW_CONFIGS = DEFAULT_AUDITORIUM.rows;
export const ALL_SEATS = DEFAULT_AUDITORIUM.seats;
export const SEAT_MAP = DEFAULT_AUDITORIUM.seatMap;
export const SEATS_BY_ROW = DEFAULT_AUDITORIUM.seatsByRow;

export const DEFAULT_SEAT_ID = 'C13';

/**
 * Find the seat in a target row whose horizontal X position is closest to referenceX.
 */
export function findClosestSeatInRow(
  targetRow: string,
  referenceX: number
): SeatData {
  const candidates = SEATS_BY_ROW[targetRow] ?? ALL_SEATS;
  let best = candidates[0];
  let bestDist = Math.abs(best.x - referenceX);
  for (const seat of candidates) {
    const d = Math.abs(seat.x - referenceX);
    if (d < bestDist) {
      best = seat;
      bestDist = d;
    }
  }
  return best;
}

export function getSeatState(
  seat: SeatData,
  selectedSet: ReadonlySet<string>
): SeatState {
  return selectedSet.has(seat.id) ? 'selected' : 'available';
}

/**
 * Sort seat IDs cleanly by row (A -> M) then ascending seat number (1 -> 28).
 */
export function sortSeatIds(seatIds: string[]): string[] {
  return [...seatIds].sort((a, b) => {
    const sa = SEAT_MAP.get(a);
    const sb = SEAT_MAP.get(b);
    if (!sa || !sb) return a.localeCompare(b);
    if (sa.row !== sb.row) return sa.row.localeCompare(sb.row);
    return sa.number - sb.number;
  });
}

export function getScreenSurfacePoint(u: number, v: number): THREE.Vector3 {
  const {
    screenWidthM,
    screenHeightM,
    screenCenterY,
    screenZ,
    screenCurveSagittaM,
  } = AUDITORIUM_SPECS;
  const x = u * (screenWidthM / 2);
  const y = screenCenterY + v * (screenHeightM / 2);
  const z = screenZ + screenCurveSagittaM * (u * u);
  return new THREE.Vector3(x, y, z);
}
