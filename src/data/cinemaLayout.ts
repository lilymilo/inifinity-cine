import * as THREE from 'three';

export type SeatAvailability = 'available' | 'occupied';
export type SeatState = 'available' | 'selected' | 'occupied';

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
  /** Seat IDs marked occupied/unavailable */
  occupiedSeatIds: string[];
}

export interface SeatData {
  id: string; // e.g. "C13", "F8", "A24"
  row: string;
  rowIndex: number; // 0 = frontmost row
  number: number; // Sequential 1..N
  section: 'main' | 'left-wing' | 'right-wing';
  status: SeatAvailability;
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
 * Layout matches the screenshot structure (22 seats M-E, 2-seat left wing + stairwell + 22 seats D-B,
 * 28 seats row A) with realistic occupied clusters across rows so users can freely select seats
 * in every row from A through M.
 */
const REALISTIC_OCCUPIED_SEATS: string[] = [
  // Row A (back row — scattered pairs)
  'A15', 'A14', 'A8', 'A7', 'A22', 'A21',
  // Row B
  'B12', 'B11', 'B10', 'B5', 'B4', 'B19', 'B18',
  // Row C (couple center pockets, leaving C13 and surrounding seats selectable)
  'C11', 'C10', 'C9', 'C16', 'C15', 'C3', 'C2',
  // Row D
  'D14', 'D13', 'D8', 'D7', 'D6', 'D20',
  // Row E
  'E12', 'E11', 'E10', 'E15', 'E14', 'E5',
  // Row F
  'F13', 'F12', 'F11', 'F10', 'F18', 'F17',
  // Row G
  'G12', 'G11', 'G9', 'G8', 'G16',
  // Row H
  'H14', 'H13', 'H7', 'H6',
  // Row J
  'J12', 'J11', 'J10', 'J16', 'J15',
  // Row K (preserving screenshot pockets while keeping plenty selectable)
  'K22', 'K14', 'K13', 'K12', 'K7', 'K6', 'K2', 'K1',
  // Row L
  'L12', 'L11',
  // Row M
  'M12', 'M11',
];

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

  occupiedSeatIds: REALISTIC_OCCUPIED_SEATS,
};

/**
 * Dynamically generates all rows, seats, spatial coordinates, and lookup tables
 * from any AuditoriumLayoutConfig.
 */
export function generateAuditoriumLayout(
  config: AuditoriumLayoutConfig
): GeneratedAuditorium {
  const occupiedSet = new Set(config.occupiedSeatIds);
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
    // Cinépolis numbers right-to-left (highest number on left -> 1 on right)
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
          status: occupiedSet.has(id) ? 'occupied' : 'available',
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

// Default generated auditorium instance (shared across 3D scene & 2D seat map)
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
 * Find the closest available seat (or closest seat overall) in a target row to a reference X.
 */
export function findClosestSeatInRow(
  targetRow: string,
  referenceX: number,
  preferAvailable = true
): SeatData {
  const candidates = SEATS_BY_ROW[targetRow] ?? ALL_SEATS;
  const pool =
    preferAvailable && candidates.some((s) => s.status === 'available')
      ? candidates.filter((s) => s.status === 'available')
      : candidates;

  let best = pool[0];
  let bestDist = Math.abs(best.x - referenceX);
  for (const seat of pool) {
    const d = Math.abs(seat.x - referenceX);
    if (d < bestDist) {
      best = seat;
      bestDist = d;
    }
  }
  return best;
}

/**
 * Resolve visual seat state given availability and current selection set.
 */
export function getSeatState(
  seat: SeatData,
  selectedSet: ReadonlySet<string>
): SeatState {
  if (seat.status === 'occupied') return 'occupied';
  if (selectedSet.has(seat.id)) return 'selected';
  return 'available';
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
