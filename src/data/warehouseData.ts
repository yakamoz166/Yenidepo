export type CellCategory = 'unblocked' | 'blocked' | 'mixed' | 'door' | 'empty';

export interface PdfBoxPct {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface BlueprintCell {
  id: string;
  etap: number;
  row: string;
  /** Leftmost axis number (higher number because 28 is left, 1 is right) */
  colStart: number;
  /** How many column bays wide this cell spans rightward */
  colSpan: number;
  /** Exact address code printed in top-left corner of cell, e.g., "A10-A13", "D15" */
  code: string;
  category: CellCategory;
  /** Denye printed on top inside cell e.g. "150/288", "150/48", "75/72 F" */
  spec?: string;
  /** Lot number or "KARIŞIK" */
  lot?: string;
  /** Additional lines printed inside cell */
  extraLines?: string[];
  /** Numeric pallet count */
  pallets?: number;
  /** Pallet count text e.g. "183 plt", "top 124", "(devamı)" */
  palletText?: string;
  /** Blockage status e.g. "blokesiz", "BLOKELİ", "karışık" */
  statusText?: string;
  /** Door label e.g. "GİRİŞ", "KAPI" */
  doorLabel?: string;
  note?: string;
  /** Exact % bounding box when loaded from a dynamically uploaded PDF */
  bboxPct?: PdfBoxPct;
}

export interface SchemaPageInfo {
  etap: number;
  title: string;
  imgSrc: string;
  width?: number;
  height?: number;
}

export interface UploadedSchemaPayload {
  schemaId: string;
  fileName: string;
  uploadedAt: string;
  pages: SchemaPageInfo[];
  cells: BlueprintCell[];
}

export const DEFAULT_PDF_PAGES: SchemaPageInfo[] = [
  {
    etap: 1,
    title: '1. ETAP — A-E Sıraları × 1-28 Aks (PDF Sayfa 1)',
    imgSrc: '/assets/etap_1.png',
  },
  {
    etap: 2,
    title: '2. ETAP — F-M Sıraları × 1-21 Aks (PDF Sayfa 2)',
    imgSrc: '/assets/etap_2.png',
  },
];

export interface RowConfig {
  row: string;
  etap: 1 | 2;
  maxAxis: number;
  minAxis: number;
}

export const ETAP1_ROWS: RowConfig[] = [
  { row: 'A', etap: 1, maxAxis: 28, minAxis: 1 },
  { row: 'B', etap: 1, maxAxis: 28, minAxis: 1 },
  { row: 'C', etap: 1, maxAxis: 28, minAxis: 1 },
  { row: 'D', etap: 1, maxAxis: 28, minAxis: 1 },
  { row: 'E', etap: 1, maxAxis: 25, minAxis: 1 },
];

export const ETAP2_ROWS: RowConfig[] = [
  { row: 'F', etap: 2, maxAxis: 21, minAxis: 1 },
  { row: 'G', etap: 2, maxAxis: 21, minAxis: 1 },
  { row: 'H', etap: 2, maxAxis: 20, minAxis: 1 },
  { row: 'I', etap: 2, maxAxis: 18, minAxis: 1 },
  { row: 'J', etap: 2, maxAxis: 18, minAxis: 1 },
  { row: 'K', etap: 2, maxAxis: 17, minAxis: 1 },
  { row: 'L', etap: 2, maxAxis: 16, minAxis: 1 },
  { row: 'M', etap: 2, maxAxis: 14, minAxis: 1 },
];

/** Exact PDF image pixel geometry (measured from Ghostscript 250 DPI render) */
export const PDF_PAGE_SIZE = {
  1: { width: 4136, height: 2924 },
  2: { width: 4134, height: 2924 },
} as const;

// Column axis X-centers (index 0 = axis 28 for Etap 1; index 0 = axis 21 for Etap 2)
const ETAP1_COL_CENTERS = [
  462.5, 583.0, 704.5, 824.5, 945.5, 1066.5, 1187.5, 1308.0, 1428.5, 1549.5,
  1670.0, 1791.5, 1912.0, 2032.5, 2153.0, 2287.0, 2407.5, 2528.5, 2649.5, 2770.5,
  2890.5, 3011.5, 3132.5, 3253.5, 3374.5, 3495.0, 3615.5, 3736.0,
];

const ETAP1_ROW_BOUNDS: Record<string, [number, number]> = {
  A: [946, 1151.5],
  B: [1151.5, 1359],
  C: [1359, 1566.5],
  D: [1566.5, 1774],
  E: [1774, 1980],
};

const ETAP2_COL_CENTERS = [
  666.5, 803.5, 941.5, 1080.0, 1217.5, 1355.0, 1493.0, 1631.5, 1783.5, 1921.5,
  2060.0, 2197.5, 2335.0, 2472.5, 2610.5, 2748.5, 2887.0, 3024.5, 3162.5, 3300.0,
  3438.0,
];

const ETAP2_ROW_BOUNDS: Record<string, [number, number]> = {
  F: [373, 609],
  G: [609, 845],
  H: [845, 1081.5],
  I: [1081.5, 1319],
  J: [1319, 1555],
  K: [1570, 1810],
  L: [1810, 2050],
  M: [2050, 2289],
};

/** Returns exact % bounding box on top of the untouched PDF page image */
export function getCellPdfBoxPct(cell: BlueprintCell): PdfBoxPct {
  if (cell.bboxPct) {
    return cell.bboxPct;
  }
  if (cell.etap === 1) {
    const { width: W, height: H } = PDF_PAGE_SIZE[1];
    const halfCol = 59.5;
    const leftIdx = 28 - cell.colStart;
    const rightIdx = leftIdx + cell.colSpan - 1;
    const x1 = ETAP1_COL_CENTERS[leftIdx] - halfCol;
    const x2 = ETAP1_COL_CENTERS[rightIdx] + halfCol;
    const [y1, y2] = ETAP1_ROW_BOUNDS[cell.row] || [946, 1151.5];
    return {
      left: (x1 / W) * 100,
      top: (y1 / H) * 100,
      width: ((x2 - x1) / W) * 100,
      height: ((y2 - y1) / H) * 100,
    };
  } else {
    const { width: W, height: H } = PDF_PAGE_SIZE[2];
    const halfCol = 67.5;
    const leftIdx = 21 - cell.colStart;
    const rightIdx = leftIdx + cell.colSpan - 1;
    const x1 = ETAP2_COL_CENTERS[leftIdx] - halfCol;
    const x2 = ETAP2_COL_CENTERS[rightIdx] + halfCol;
    const [y1, y2] = ETAP2_ROW_BOUNDS[cell.row] || [373, 609];
    return {
      left: (x1 / W) * 100,
      top: (y1 / H) * 100,
      width: ((x2 - x1) / W) * 100,
      height: ((y2 - y1) / H) * 100,
    };
  }
}

/** Exact pallet & door cells transcribed directly from Yeni_Ambar_Yerlesim_Etap1_Etap2_A3-14.pdf */
export const INITIAL_OCCUPIED_CELLS: BlueprintCell[] = [
  // ================= 1. ETAP — ROW A =================
  {
    id: 'A24',
    etap: 1,
    row: 'A',
    colStart: 24,
    colSpan: 1,
    code: 'A24',
    category: 'door',
    doorLabel: 'GİRİŞ',
    note: 'Kuzey Giriş Kapısı (A24)',
  },
  {
    id: 'A22',
    etap: 1,
    row: 'A',
    colStart: 22,
    colSpan: 1,
    code: 'A22',
    category: 'unblocked',
    spec: '300/96 F',
    lot: 'F020022',
    pallets: 86,
    palletText: '86 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'A20',
    etap: 1,
    row: 'A',
    colStart: 20,
    colSpan: 1,
    code: 'A20',
    category: 'mixed',
    spec: '150/144 F',
    lot: 'KARIŞIK',
    extraLines: ['9 lot', 'S: 19', 'B: 105'],
    pallets: 124,
    palletText: 'top 124',
    statusText: 'karışık',
  },
  {
    id: 'A18',
    etap: 1,
    row: 'A',
    colStart: 18,
    colSpan: 1,
    code: 'A18',
    category: 'unblocked',
    spec: '50/36 F',
    lot: 'F020024',
    pallets: 68,
    palletText: '68 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'A16',
    etap: 1,
    row: 'A',
    colStart: 16,
    colSpan: 1,
    code: 'A16',
    category: 'unblocked',
    spec: '50/36 F',
    lot: 'F010024',
    pallets: 74,
    palletText: '74 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'A10-A13',
    etap: 1,
    row: 'A',
    colStart: 13,
    colSpan: 4,
    code: 'A10-A13',
    category: 'unblocked',
    spec: '300/144',
    lot: '11754',
    pallets: 430,
    palletText: '430 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'A8',
    etap: 1,
    row: 'A',
    colStart: 8,
    colSpan: 1,
    code: 'A8',
    category: 'unblocked',
    spec: '75/36',
    lot: '101731',
    pallets: 75,
    palletText: '75 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'A2-A4',
    etap: 1,
    row: 'A',
    colStart: 4,
    colSpan: 3,
    code: 'A2-A4',
    category: 'unblocked',
    spec: '150/48',
    lot: '41732',
    pallets: 305,
    palletText: '305 plt',
    statusText: 'blokesiz',
  },

  // ================= 1. ETAP — ROW B =================
  {
    id: 'B25',
    etap: 1,
    row: 'B',
    colStart: 25,
    colSpan: 1,
    code: 'B25',
    category: 'unblocked',
    spec: '150/48 F',
    lot: 'F030021',
    pallets: 28,
    palletText: '28 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'B22',
    etap: 1,
    row: 'B',
    colStart: 22,
    colSpan: 1,
    code: 'B22',
    category: 'unblocked',
    spec: '75/144',
    lot: '21790',
    pallets: 68,
    palletText: '68 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'B20',
    etap: 1,
    row: 'B',
    colStart: 20,
    colSpan: 1,
    code: 'B20',
    category: 'unblocked',
    spec: '75/72',
    lot: '51779',
    pallets: 123,
    palletText: '123 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'B17',
    etap: 1,
    row: 'B',
    colStart: 17,
    colSpan: 1,
    code: 'B17',
    category: 'unblocked',
    spec: '100/144',
    lot: '31788',
    pallets: 32,
    palletText: '32 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'B15',
    etap: 1,
    row: 'B',
    colStart: 15,
    colSpan: 1,
    code: 'B15',
    category: 'unblocked',
    spec: '100/36',
    lot: '31781',
    pallets: 143,
    palletText: '143 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'B12-B13',
    etap: 1,
    row: 'B',
    colStart: 13,
    colSpan: 2,
    code: 'B12-B13',
    category: 'unblocked',
    spec: '150/144',
    lot: '21780',
    pallets: 162,
    palletText: '162 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'B8',
    etap: 1,
    row: 'B',
    colStart: 8,
    colSpan: 1,
    code: 'B8',
    category: 'unblocked',
    spec: '150/48',
    lot: '11776',
    pallets: 160,
    palletText: '160 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'B5-B6',
    etap: 1,
    row: 'B',
    colStart: 6,
    colSpan: 2,
    code: 'B5-B6',
    category: 'blocked',
    spec: '75/36',
    lot: '21778 / 101731',
    extraLines: ['21778: 258', '101731: 56 DEG'],
    pallets: 314,
    palletText: '314 plt',
    statusText: 'BLOKELİ / DEG',
  },
  {
    id: 'B3',
    etap: 1,
    row: 'B',
    colStart: 3,
    colSpan: 1,
    code: 'B3',
    category: 'unblocked',
    spec: '50/36 F',
    lot: 'F020002 / F010002',
    extraLines: ['F020002: 25', 'F010002: 21'],
    pallets: 46,
    palletText: '46 plt',
    statusText: 'blokesiz',
  },

  // ================= 1. ETAP — ROW C =================
  {
    id: 'C17-C22',
    etap: 1,
    row: 'C',
    colStart: 22,
    colSpan: 6,
    code: 'C17-C22',
    category: 'unblocked',
    spec: '300/96',
    lot: '31775',
    pallets: 820,
    palletText: '820 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'C15',
    etap: 1,
    row: 'C',
    colStart: 15,
    colSpan: 1,
    code: 'C15',
    category: 'unblocked',
    spec: '150/144',
    lot: '31780',
    pallets: 196,
    palletText: '196 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'C13',
    etap: 1,
    row: 'C',
    colStart: 13,
    colSpan: 1,
    code: 'C13',
    category: 'unblocked',
    spec: '75/72 F',
    lot: 'F010012',
    pallets: 166,
    palletText: '166 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'C11',
    etap: 1,
    row: 'C',
    colStart: 11,
    colSpan: 1,
    code: 'C11',
    category: 'mixed',
    spec: '100/36',
    lot: 'KARIŞIK',
    extraLines: ['6 lot', 'S: 39', 'B: 142'],
    pallets: 181,
    palletText: 'top 181',
    statusText: 'karışık',
  },
  {
    id: 'C8-C9',
    etap: 1,
    row: 'C',
    colStart: 9,
    colSpan: 2,
    code: 'C8-C9',
    category: 'unblocked',
    spec: '75/36',
    lot: '11778',
    pallets: 232,
    palletText: '232 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'C6',
    etap: 1,
    row: 'C',
    colStart: 6,
    colSpan: 1,
    code: 'C6',
    category: 'blocked',
    spec: '150/48',
    lot: '11776',
    pallets: 80,
    palletText: '80 plt',
    statusText: 'BLOKELİ',
  },

  // ================= 1. ETAP — ROW D =================
  {
    id: 'D17',
    etap: 1,
    row: 'D',
    colStart: 17,
    colSpan: 1,
    code: 'D17',
    category: 'unblocked',
    spec: '300/96',
    lot: '31775',
    extraLines: ['(devamı)'],
    palletText: '(devamı)',
    statusText: 'blokesiz',
  },
  {
    id: 'D15',
    etap: 1,
    row: 'D',
    colStart: 15,
    colSpan: 1,
    code: 'D15',
    category: 'unblocked',
    spec: '150/288',
    lot: '31787',
    pallets: 183,
    palletText: '183 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'D4',
    etap: 1,
    row: 'D',
    colStart: 4,
    colSpan: 1,
    code: 'D4',
    category: 'blocked',
    spec: '68/24 F',
    lot: 'F010020 / F010001 / F050001',
    extraLines: ['F010020: 78', 'F010001: 10', 'F050001: 1'],
    pallets: 89,
    palletText: '89 plt',
    statusText: 'BLOKELİ',
  },
  {
    id: 'D2',
    etap: 1,
    row: 'D',
    colStart: 2,
    colSpan: 1,
    code: 'D2',
    category: 'blocked',
    spec: '150/96',
    lot: '81729',
    pallets: 115,
    palletText: '115 plt',
    statusText: 'BLOKELİ',
  },

  // ================= 1. ETAP — ROW E =================
  {
    id: 'E20',
    etap: 1,
    row: 'E',
    colStart: 20,
    colSpan: 1,
    code: 'E20',
    category: 'door',
    doorLabel: 'KAPI',
    note: '1. ve 2. Etap Geçiş Kapısı (E20-F20)',
  },
  {
    id: 'E15-E16',
    etap: 1,
    row: 'E',
    colStart: 16,
    colSpan: 2,
    code: 'E15-E16',
    category: 'unblocked',
    spec: '75/72',
    lot: '41779',
    pallets: 249,
    palletText: '249 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'E13',
    etap: 1,
    row: 'E',
    colStart: 13,
    colSpan: 1,
    code: 'E13',
    category: 'mixed',
    spec: '75/72',
    lot: '41779',
    extraLines: ['1B+1C', '167 S', '13 B'],
    pallets: 180,
    palletText: 'top 180',
    statusText: 'karışık',
  },
  {
    id: 'E10-E11',
    etap: 1,
    row: 'E',
    colStart: 11,
    colSpan: 2,
    code: 'E10-E11',
    category: 'unblocked',
    spec: '150/48',
    lot: '61732',
    pallets: 273,
    palletText: '273 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'E8',
    etap: 1,
    row: 'E',
    colStart: 8,
    colSpan: 1,
    code: 'E8',
    category: 'blocked',
    spec: '150/96',
    lot: '11777',
    pallets: 135,
    palletText: '135 plt',
    statusText: 'BLOKELİ',
  },
  {
    id: 'E6',
    etap: 1,
    row: 'E',
    colStart: 6,
    colSpan: 1,
    code: 'E6',
    category: 'unblocked',
    spec: '150/48',
    lot: '21753',
    pallets: 81,
    palletText: '81 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'E4',
    etap: 1,
    row: 'E',
    colStart: 4,
    colSpan: 1,
    code: 'E4',
    category: 'blocked',
    spec: '100/36',
    lot: '11781',
    pallets: 140,
    palletText: '140 plt',
    statusText: 'BLOKELİ',
  },

  // ================= 2. ETAP — ROW F =================
  {
    id: 'F20',
    etap: 2,
    row: 'F',
    colStart: 20,
    colSpan: 1,
    code: 'F20',
    category: 'door',
    doorLabel: 'KAPI',
    note: '1. ve 2. Etap Geçiş Kapısı (E20-F20)',
  },
  {
    id: 'F18-F20',
    etap: 2,
    row: 'F',
    colStart: 19,
    colSpan: 2,
    code: 'F18-F20',
    category: 'unblocked',
    spec: '75/72',
    lot: '21755',
    pallets: 480,
    palletText: '480 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'F16',
    etap: 2,
    row: 'F',
    colStart: 16,
    colSpan: 1,
    code: 'F16',
    category: 'unblocked',
    spec: '75/72',
    lot: '11779',
    pallets: 187,
    palletText: '187 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'F14',
    etap: 2,
    row: 'F',
    colStart: 14,
    colSpan: 1,
    code: 'F14',
    category: 'blocked',
    spec: '75/72',
    lot: '11779',
    pallets: 149,
    palletText: '149 plt',
    statusText: 'BLOKELİ',
  },
  {
    id: 'F12',
    etap: 2,
    row: 'F',
    colStart: 12,
    colSpan: 1,
    code: 'F12',
    category: 'unblocked',
    spec: '75/72',
    lot: '11757',
    pallets: 90,
    palletText: '90 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'F10',
    etap: 2,
    row: 'F',
    colStart: 10,
    colSpan: 1,
    code: 'F10',
    category: 'blocked',
    spec: '75/72',
    lot: '61730',
    pallets: 234,
    palletText: '234 plt',
    statusText: 'BLOKELİ',
  },
  {
    id: 'F8',
    etap: 2,
    row: 'F',
    colStart: 8,
    colSpan: 1,
    code: 'F8',
    category: 'unblocked',
    spec: '75/72',
    lot: '61730',
    pallets: 41,
    palletText: '41 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'F6',
    etap: 2,
    row: 'F',
    colStart: 6,
    colSpan: 1,
    code: 'F6',
    category: 'blocked',
    spec: '75/36',
    lot: '11778',
    pallets: 181,
    palletText: '181 plt',
    statusText: 'BLOKELİ',
  },

  // ================= 2. ETAP — ROW G =================
  {
    id: 'G10',
    etap: 2,
    row: 'G',
    colStart: 10,
    colSpan: 1,
    code: 'G10',
    category: 'unblocked',
    spec: '300/576',
    lot: '11792',
    pallets: 29,
    palletText: '29 plt',
    statusText: 'blokesiz',
  },

  // ================= 2. ETAP — ROW H =================
  {
    id: 'H16-H17',
    etap: 2,
    row: 'H',
    colStart: 17,
    colSpan: 2,
    code: 'H16-H17',
    category: 'unblocked',
    spec: '300/96',
    lot: '11775',
    pallets: 140,
    palletText: '140 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'H12-H14',
    etap: 2,
    row: 'H',
    colStart: 14,
    colSpan: 3,
    code: 'H12-H14',
    category: 'unblocked',
    spec: '150/288',
    lot: '11787',
    pallets: 459,
    palletText: '459 plt',
    statusText: 'blokesiz',
  },
  {
    id: 'H10',
    etap: 2,
    row: 'H',
    colStart: 10,
    colSpan: 1,
    code: 'H10',
    category: 'blocked',
    spec: '75/36',
    lot: '101731',
    pallets: 65,
    palletText: '65 plt',
    statusText: 'BLOKELİ',
  },
  {
    id: 'H8',
    etap: 2,
    row: 'H',
    colStart: 8,
    colSpan: 1,
    code: 'H8',
    category: 'blocked',
    spec: '150/48',
    lot: '61732',
    pallets: 94,
    palletText: '94 plt',
    statusText: 'BLOKELİ',
  },
  {
    id: 'H6',
    etap: 2,
    row: 'H',
    colStart: 6,
    colSpan: 1,
    code: 'H6',
    category: 'blocked',
    spec: '75/36',
    lot: '21778',
    pallets: 144,
    palletText: '144 plt',
    statusText: 'BLOKELİ',
  },
  {
    id: 'H4',
    etap: 2,
    row: 'H',
    colStart: 4,
    colSpan: 1,
    code: 'H4',
    category: 'mixed',
    spec: '75/72',
    lot: '41730',
    extraLines: ['53 S', '57 B'],
    pallets: 110,
    palletText: 'top 110',
    statusText: 'karışık',
  },
];

/** Build complete clickable cell list for both pages (occupied + empty bays) */
export function buildAllPdfCells(): BlueprintCell[] {
  const occupiedByEtap = new Map<string, BlueprintCell>();
  for (const c of INITIAL_OCCUPIED_CELLS) {
    occupiedByEtap.set(`${c.etap}:${c.id}`, c);
  }

  const all: BlueprintCell[] = [];
  for (const rowCfg of [...ETAP1_ROWS, ...ETAP2_ROWS]) {
    const rowOccupied = INITIAL_OCCUPIED_CELLS.filter(
      (c) => c.etap === rowCfg.etap && c.row === rowCfg.row,
    );
    let axis = rowCfg.maxAxis;
    while (axis >= rowCfg.minAxis) {
      const exact = rowOccupied.find((c) => c.colStart === axis && c.category !== 'door');
      const door = rowOccupied.find((c) => c.colStart === axis && c.category === 'door');
      if (exact) {
        all.push(exact);
        axis -= exact.colSpan;
      } else if (door) {
        all.push(door);
        axis -= door.colSpan;
      } else {
        const covered = rowOccupied.find(
          (c) => axis < c.colStart && axis > c.colStart - c.colSpan,
        );
        if (!covered) {
          const code = `${rowCfg.row}${axis}`;
          all.push({
            id: code,
            etap: rowCfg.etap,
            row: rowCfg.row,
            colStart: axis,
            colSpan: 1,
            code,
            category: 'empty',
          });
        }
        axis -= 1;
      }
    }
  }
  return all;
}

export function normalizeQuery(input: string): string {
  return input
    .toLowerCase()
    .replace(/['’]?(ye|ya|e|a)\b/g, ' ')
    .replace(/[ışğüöç]/g, (ch) => {
      const map: Record<string, string> = {
        ı: 'i',
        ş: 's',
        ğ: 'g',
        ü: 'u',
        ö: 'o',
        ç: 'c',
      };
      return map[ch] || ch;
    })
    .replace(/[/\\\-_,.:;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildCellSearchIndex(cell: BlueprintCell): string {
  const parts: string[] = [
    cell.code,
    cell.id,
    `${cell.etap}. etap`,
    cell.spec || '',
    cell.lot || '',
    cell.palletText || '',
    cell.statusText || '',
    cell.doorLabel || '',
    cell.note || '',
    ...(cell.extraLines || []),
  ];

  if (cell.colSpan > 1) {
    for (let i = 0; i < cell.colSpan; i++) {
      parts.push(`${cell.row}${cell.colStart - i}`);
    }
  }

  if (cell.spec) {
    parts.push(cell.spec.replace(/\s+/g, ''));
  }

  return normalizeQuery(parts.join(' '));
}

export function matchesSearch(cell: BlueprintCell, rawQuery: string): boolean {
  const normalized = normalizeQuery(rawQuery);
  if (!normalized) return false;
  const tokens = normalized.split(' ').filter(Boolean);
  const haystack = buildCellSearchIndex(cell);
  const compactHaystack = haystack.replace(/\s+/g, '');
  const compactQuery = normalized.replace(/\s+/g, '');

  if (compactHaystack.includes(compactQuery)) return true;
  return tokens.every((token) => haystack.includes(token));
}
