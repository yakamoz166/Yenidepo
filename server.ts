import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { GoogleGenAI } from '@google/genai';

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = process.cwd();
const UPLOADS_DIR = path.join(ROOT_DIR, 'public', 'uploads');
const ACTIVE_SCHEMA_PATH = path.join(UPLOADS_DIR, 'active_schema.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

interface BoxPct {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface ExtractedCell {
  id: string;
  etap: number;
  row: string;
  colStart: number;
  colSpan: number;
  code: string;
  category: 'unblocked' | 'blocked' | 'mixed' | 'door' | 'empty';
  spec?: string;
  lot?: string;
  extraLines?: string[];
  pallets?: number;
  palletText?: string;
  statusText?: string;
  doorLabel?: string;
  note?: string;
  bboxPct?: BoxPct;
}

interface DetectedGeometry {
  width: number;
  height: number;
  colCentersPct: number[];
  rowBoundsPct: Array<[number, number]>;
}

interface SchemaPageInfo {
  etap: number;
  title: string;
  imgSrc: string;
  width: number;
  height: number;
}

interface ActiveSchemaPayload {
  schemaId: string;
  fileName: string;
  uploadedAt: string;
  pages: SchemaPageInfo[];
  cells: ExtractedCell[];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

/**
 * Detect exact pixel/percentage grid coordinates (blue axis circles + horizontal grid walls)
 * from a Ghostscript-rendered AutoCAD warehouse PNG page.
 */
async function detectPageGeometry(pngPath: string): Promise<DetectedGeometry> {
  const tmpPpm = `${pngPath}.tmp.ppm`;
  try {
    await execFileAsync('convert', [pngPath, tmpPpm]);
    const pyScript = `
import json, sys
ppm_path = sys.argv[1]
with open(ppm_path, 'rb') as f:
    f.readline()
    line = f.readline()
    while line.startswith(b'#'):
        line = f.readline()
    w, h = map(int, line.split())
    f.readline()
    data = f.read()

# 1. Detect blue axis circles in upper half (y between 4% and 34% of height)
y_min = int(h * 0.04)
y_max = int(h * 0.34)
x_min = int(w * 0.05)
x_max = int(w * 0.96)

blue_cols = []
for x in range(x_min, x_max, 2):
    cnt = 0
    for y in range(y_min, y_max, 2):
        i = (y * w + x) * 3
        r, g, b = data[i], data[i+1], data[i+2]
        if b > r + 40 and r < 110:
            cnt += 1
    if cnt > 6:
        blue_cols.append(x)

clusters = []
for x in blue_cols:
    if not clusters or x > clusters[-1][-1] + 12:
        clusters.append([x])
    else:
        clusters[-1].append(x)

centers = [round(sum(c)/len(c), 1) for c in clusters if len(c) >= 3]
# Filter out the rightmost row-letter column circle if it sits >1.35x bay width past previous
col_centers = centers
if len(centers) >= 4:
    diffs = [centers[i+1] - centers[i] for i in range(len(centers)-2)]
    med = sorted(diffs)[len(diffs)//2] if diffs else 120
    if centers[-1] - centers[-2] > med * 1.18:
        col_centers = centers[:-1]

# 2. Detect major horizontal grid lines inside the grid X span
gx0 = int(col_centers[0]) if col_centers else int(w * 0.15)
gx1 = int(col_centers[-1]) if col_centers else int(w * 0.88)
if gx1 <= gx0 + 100:
    gx0, gx1 = int(w * 0.15), int(w * 0.88)

row_dark = []
for y in range(int(h * 0.10), int(h * 0.88)):
    cnt = 0
    base = y * w * 3
    steps = 0
    for x in range(gx0, gx1, 6):
        steps += 1
        i = base + x * 3
        if data[i] < 165 and data[i+1] < 165 and data[i+2] < 165:
            cnt += 1
    if steps > 0 and cnt > steps * 0.48:
        row_dark.append(y)

h_clusters = []
for y in row_dark:
    if not h_clusters or y > h_clusters[-1][-1] + 6:
        h_clusters.append([y])
    else:
        h_clusters[-1].append(y)
h_lines = [round(sum(c)/len(c), 1) for c in h_clusters]

# Group into true grid row dividers (~170-290px spacing at 220dpi)
row_lines = []
for y in h_lines:
    if not row_lines:
        row_lines.append(y)
    elif y - row_lines[-1] > h * 0.055:
        row_lines.append(y)

row_bounds = []
for i in range(len(row_lines) - 1):
    gap = row_lines[i+1] - row_lines[i]
    if h * 0.055 <= gap <= h * 0.13:
        row_bounds.append([round((row_lines[i] / h) * 100, 3), round((row_lines[i+1] / h) * 100, 3)])

print(json.dumps({
    "width": w,
    "height": h,
    "colCentersPct": [round((c / w) * 100, 3) for c in col_centers],
    "rowBoundsPct": row_bounds,
}))
`;
    const { stdout } = await execFileAsync('python3', ['-c', pyScript, tmpPpm]);
    return JSON.parse(stdout.trim()) as DetectedGeometry;
  } finally {
    fs.rmSync(tmpPpm, { force: true });
  }
}

/**
 * Use Gemini 4 Hydrogen via Interactions API to read every pallet cell, denye, lot,
 * pallet count, and blockage status from an AutoCAD warehouse blueprint page PNG.
 */
async function extractCellsWithGemini(
  pngPath: string,
  pageNumber: number,
  expectedCols: number,
): Promise<{
  etap: number;
  title: string;
  rows: Array<{ row: string; maxAxis: number; minAxis: number }>;
  cells: ExtractedCell[];
}> {
  const ai = getGeminiClient();
  const base64Png = fs.readFileSync(pngPath).toString('base64');

  const prompt = `Bu görsel bir depo/ambar palet yerleşim planının ${pageNumber}. sayfasıdır (AutoCAD çıktısı).
Şemadaki TÜM bilgileri eksiksiz ve birebir oku:
1. Sayfanın etap numarasını (1 veya 2 vb.) ve başlığını oku.
2. Sağ taraftaki sıra harflerini yukarıdan aşağıya sırayla çıkar (örneğin 1. etap için A, B, C, D, E; 2. etap için F, G, H, I, J, K, L, M) ve her sıranın soldan sağa aks aralığını (maxAxis ve minAxis; aks numaraları sağda 1'den başlayıp sola doğru büyür). Tespit edilen aks sütun sayısı yaklaşık ${expectedCols} adettir.
3. Şemadaki TÜM dolu palet kutucuklarını ve GİRİŞ/KAPI kutucuklarını tek tek çıkar:
   - "code": Kutucuğun sol üst köşesinde yazan küçük adres kodu (ör. "A10-A13", "D15", "F18-F20", "A22", "B5-B6").
   - "row": Sıra harfi (ör. "A", "D", "F", "H").
   - "colStart": Kutucuğun kapladığı en sol (en büyük) aks numarası (ör. "A10-A13" için 13; "F18-F20" kapı hariç yeşil kutu 19'dan başlıyorsa 19, colSpan 2; tek hücre "D15" için 15, colSpan 1).
   - "colSpan": Kutucuğun yatayda kapladığı aks sütun sayısı (1, 2, 3, 4, 6 vb.).
   - "category": Yeşil "blokesiz" kutular için "unblocked", turuncu/kahve "BLOKELİ" kutular için "blocked", "KARIŞIK" veya karma durumlu kutular için "mixed", mavi GİRİŞ/KAPI alanları için "door".
   - "spec": Kutucuğun ortasında en üstte yazan DENYE bilgisi (ör. "150/48", "150/288", "300/96 F", "75/72").
   - "lot": Denyenin hemen altında yazan LOT numarası veya "KARIŞIK" (ör. "41732", "31787", "F020022"). Birden fazla lot varsa "/" ile birleştir (ör. "F020002 / F010002").
   - "extraLines": Kutuda ek satırlar varsa dizi olarak ekle (ör. ["F020002: 25", "F010002: 21"] veya ["9 lot", "S: 19", "B: 105"]).
   - "pallets": Toplam palet adedi tam sayı olarak (varsa).
   - "palletText": Palet adedi metni (ör. "305 plt", "top 124", "(devamı)").
   - "statusText": Alt kısımda yazan blokaj durumu ("blokesiz", "BLOKELİ", "karışık", "BLOKELİ / DEG").
   - "doorLabel": Kapı/Giriş ise "GİRİŞ" veya "KAPI".

Hiçbir dolu hücreyi atlama, rakamları ve harfleri (özellikle F010024 gibi lotları, 150/48, 150/288 gibi denyeleri) birebir doğru oku.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: [
      {
        type: 'image',
        mime_type: 'image/png',
        data: base64Png,
      },
      {
        type: 'text',
        text: prompt,
      },
    ],
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          etap: { type: 'integer' },
          title: { type: 'string' },
          rows: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                row: { type: 'string' },
                maxAxis: { type: 'integer' },
                minAxis: { type: 'integer' },
              },
              required: ['row', 'maxAxis', 'minAxis'],
            },
          },
          cells: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                code: { type: 'string' },
                row: { type: 'string' },
                colStart: { type: 'integer' },
                colSpan: { type: 'integer' },
                category: {
                  type: 'string',
                  enum: ['unblocked', 'blocked', 'mixed', 'door'],
                },
                spec: { type: 'string' },
                lot: { type: 'string' },
                extraLines: {
                  type: 'array',
                  items: { type: 'string' },
                },
                pallets: { type: 'integer' },
                palletText: { type: 'string' },
                statusText: { type: 'string' },
                doorLabel: { type: 'string' },
              },
              required: ['code', 'row', 'colStart', 'colSpan', 'category'],
            },
          },
        },
        required: ['etap', 'title', 'rows', 'cells'],
      },
    },
  });

  const jsonText = interaction.output_text?.trim();
  if (!jsonText) {
    throw new Error('EMPTY_MODEL_RESPONSE');
  }
  const parsed = JSON.parse(jsonText) as {
    etap: number;
    title: string;
    rows: Array<{ row: string; maxAxis: number; minAxis: number }>;
    cells: ExtractedCell[];
  };
  return parsed;
}

/**
 * Compute exact percentage bounding box for every cell on a page using detected grid geometry.
 */
function assignBoundingBoxesForPage(
  etap: number,
  rows: Array<{ row: string; maxAxis: number; minAxis: number }>,
  occupiedCells: ExtractedCell[],
  geom: DetectedGeometry,
): ExtractedCell[] {
  const maxAxisOverall = Math.max(...rows.map((r) => r.maxAxis), geom.colCentersPct.length || 1);

  // Build reliable column center array of length maxAxisOverall
  let centersPct = [...geom.colCentersPct];
  if (centersPct.length !== maxAxisOverall) {
    // Fallback evenly spaced across standard blueprint area if circle count differed
    const startPct = centersPct.length > 0 ? centersPct[0] : 13.5;
    const endPct = centersPct.length > 1 ? centersPct[centersPct.length - 1] : 88.0;
    const step = (endPct - startPct) / Math.max(1, maxAxisOverall - 1);
    centersPct = Array.from({ length: maxAxisOverall }, (_, i) =>
      Number((startPct + i * step).toFixed(3)),
    );
  }

  const colWidths = centersPct.map((_, idx) => {
    if (idx < centersPct.length - 1) return (centersPct[idx + 1] - centersPct[idx]) * 0.96;
    if (idx > 0) return (centersPct[idx] - centersPct[idx - 1]) * 0.96;
    return 3.0;
  });

  // Build reliable row vertical bounds
  let rowBounds = [...geom.rowBoundsPct];
  if (rowBounds.length < rows.length) {
    const yStart = rowBounds.length > 0 ? rowBounds[0][0] : 13.0;
    const yEnd = rowBounds.length > 0 ? rowBounds[rowBounds.length - 1][1] : 76.0;
    const totalSpan = Math.max(30, yEnd - yStart);
    const stepY = totalSpan / Math.max(1, rows.length);
    rowBounds = rows.map((_, i) => [
      Number((yStart + i * stepY).toFixed(3)),
      Number((yStart + (i + 1) * stepY).toFixed(3)),
    ]);
  }

  const rowMap = new Map<string, [number, number]>();
  rows.forEach((r, idx) => {
    rowMap.set(r.row.toUpperCase(), rowBounds[idx] || [20, 30]);
  });

  const makeBox = (rowLetter: string, colStart: number, colSpan: number): BoxPct => {
    const leftIdx = Math.max(0, Math.min(maxAxisOverall - 1, maxAxisOverall - colStart));
    const rightIdx = Math.max(leftIdx, Math.min(maxAxisOverall - 1, leftIdx + Math.max(1, colSpan) - 1));
    const left = centersPct[leftIdx] - colWidths[leftIdx] / 2;
    const right = centersPct[rightIdx] + colWidths[rightIdx] / 2;
    const [top, bottom] = rowMap.get(rowLetter.toUpperCase()) || [20, 30];
    return {
      left: Number(left.toFixed(3)),
      top: Number(top.toFixed(3)),
      width: Number(Math.max(1.5, right - left).toFixed(3)),
      height: Number(Math.max(2.0, bottom - top).toFixed(3)),
    };
  };

  const result: ExtractedCell[] = [];
  for (const rowCfg of rows) {
    const rowLetter = rowCfg.row.toUpperCase();
    const rowOccupied = occupiedCells
      .filter((c) => c.row.toUpperCase() === rowLetter)
      .map((c) => ({
        ...c,
        id: c.code || `${rowLetter}${c.colStart}`,
        etap,
        row: rowLetter,
        colSpan: Math.max(1, c.colSpan || 1),
        bboxPct: makeBox(rowLetter, c.colStart, c.colSpan || 1),
      }));

    let axis = rowCfg.maxAxis;
    while (axis >= rowCfg.minAxis) {
      const exactNonDoor = rowOccupied.find((c) => c.colStart === axis && c.category !== 'door');
      const exactDoor = rowOccupied.find((c) => c.colStart === axis && c.category === 'door');
      if (exactNonDoor) {
        result.push(exactNonDoor);
        axis -= exactNonDoor.colSpan;
      } else if (exactDoor) {
        result.push(exactDoor);
        axis -= exactDoor.colSpan;
      } else {
        const covered = rowOccupied.find(
          (c) => axis < c.colStart && axis > c.colStart - c.colSpan,
        );
        if (!covered) {
          const code = `${rowLetter}${axis}`;
          result.push({
            id: code,
            etap,
            row: rowLetter,
            colStart: axis,
            colSpan: 1,
            code,
            category: 'empty',
            bboxPct: makeBox(rowLetter, axis, 1),
          });
        }
        axis -= 1;
      }
    }
  }

  return result;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Return currently uploaded active schema if present
  app.get('/api/schema/active', (_req, res) => {
    try {
      if (!fs.existsSync(ACTIVE_SCHEMA_PATH)) {
        res.json({ active: null });
        return;
      }
      const raw = fs.readFileSync(ACTIVE_SCHEMA_PATH, 'utf-8');
      res.json({ active: JSON.parse(raw) });
    } catch (err) {
      console.error('Failed to read active schema:', err);
      res.status(500).json({ error: 'Aktif şema okunamadı.' });
    }
  });

  // Reset back to built-in default PDF schema
  app.delete('/api/schema/active', (_req, res) => {
    try {
      if (fs.existsSync(ACTIVE_SCHEMA_PATH)) {
        fs.rmSync(ACTIVE_SCHEMA_PATH, { force: true });
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Failed to reset active schema:', err);
      res.status(500).json({ error: 'Varsayılan şemaya dönülemedi.' });
    }
  });

  // Upload a new PDF blueprint, render its exact pages, and extract all cells & coordinates
  app.post('/api/schema/upload', async (req, res) => {
    const schemaId = `schema_${Date.now()}`;
    const schemaDir = path.join(UPLOADS_DIR, schemaId);
    const tmpPdfPath = `/tmp/${schemaId}.pdf`;

    try {
      const { fileName, pdfBase64 } = req.body as {
        fileName?: string;
        pdfBase64?: string;
      };

      if (!pdfBase64 || typeof pdfBase64 !== 'string') {
        res.status(400).json({ error: 'PDF dosyası bulunamadı.' });
        return;
      }

      const cleanedBase64 = pdfBase64.replace(/^data:application\/pdf;base64,/, '');
      const pdfBuffer = Buffer.from(cleanedBase64, 'base64');

      if (pdfBuffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        res.status(400).json({ error: 'Lütfen geçerli bir PDF dosyası yükleyin.' });
        return;
      }

      fs.mkdirSync(schemaDir, { recursive: true });
      fs.writeFileSync(tmpPdfPath, pdfBuffer);

      // Render every PDF page to crisp 220 DPI PNG via Ghostscript
      await execFileAsync('gs', [
        '-q',
        '-dNOPAUSE',
        '-dBATCH',
        '-sDEVICE=png16m',
        '-r220',
        `-sOutputFile=${path.join(schemaDir, 'page_%d.png')}`,
        tmpPdfPath,
      ]);

      const pageFiles = fs
        .readdirSync(schemaDir)
        .filter((f) => /^page_\d+\.png$/.test(f))
        .sort((a, b) => {
          const na = parseInt(a.match(/\d+/)?.[0] || '0', 10);
          const nb = parseInt(b.match(/\d+/)?.[0] || '0', 10);
          return na - nb;
        });

      if (pageFiles.length === 0) {
        res.status(400).json({ error: 'PDF sayfaları görüntüye dönüştürülemedi.' });
        return;
      }

      const pages: SchemaPageInfo[] = [];
      const allCells: ExtractedCell[] = [];

      for (let i = 0; i < pageFiles.length; i++) {
        const pageFile = pageFiles[i];
        const pngPath = path.join(schemaDir, pageFile);
        const pageNum = i + 1;

        const geom = await detectPageGeometry(pngPath);
        const extracted = await extractCellsWithGemini(
          pngPath,
          pageNum,
          geom.colCentersPct.length || (pageNum === 1 ? 28 : 21),
        );

        const etapNum = extracted.etap || pageNum;
        const pageCells = assignBoundingBoxesForPage(
          etapNum,
          extracted.rows,
          extracted.cells,
          geom,
        );

        pages.push({
          etap: etapNum,
          title: extracted.title || `${etapNum}. ETAP (PDF Sayfa ${pageNum})`,
          imgSrc: `/uploads/${schemaId}/${pageFile}`,
          width: geom.width,
          height: geom.height,
        });

        allCells.push(...pageCells);
      }

      const payload: ActiveSchemaPayload = {
        schemaId,
        fileName: fileName || 'guncel_sema.pdf',
        uploadedAt: new Date().toISOString(),
        pages,
        cells: allCells,
      };

      fs.writeFileSync(ACTIVE_SCHEMA_PATH, JSON.stringify(payload, null, 2), 'utf-8');
      res.json({ active: payload });
    } catch (err: unknown) {
      fs.rmSync(schemaDir, { recursive: true, force: true });
      const msg = err instanceof Error ? err.message : String(err);
      console.error('PDF upload/parse error:', err);

      if (msg.includes('MISSING_GEMINI_API_KEY') || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
        res.status(500).json({
          error:
            'Gemini API anahtarı yapılandırılmamış veya geçersiz. Lütfen Settings > Secrets panelinden GEMINI_API_KEY değerini kontrol edin.',
        });
        return;
      }
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
        res.status(429).json({
          error:
            'API kullanım kotası aşıldı. Lütfen kısa bir süre sonra tekrar deneyin veya Settings > Secrets panelinden ücretli API anahtarı seçin.',
        });
        return;
      }

      res.status(500).json({
        error: `PDF şeması işlenirken bir hata oluştu: ${msg}`,
      });
    } finally {
      fs.rmSync(tmpPdfPath, { force: true });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
