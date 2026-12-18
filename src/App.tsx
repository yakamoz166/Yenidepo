import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Search,
  X,
  ZoomIn,
  ZoomOut,
  Printer,
  MapPin,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Layers,
  Grid,
  List,
  Upload,
  RotateCcw,
  Loader2,
  FileText,
} from 'lucide-react';
import {
  BlueprintCell,
  DEFAULT_PDF_PAGES,
  INITIAL_OCCUPIED_CELLS,
  SchemaPageInfo,
  UploadedSchemaPayload,
  buildAllPdfCells,
  matchesSearch,
} from './data/warehouseData';
import { PdfBlueprintViewer } from './components/PdfBlueprintViewer';
import { CellDetailPanel } from './components/CellDetailPanel';
import { AddressCardModal } from './components/AddressCardModal';
import { NotFoundModal } from './components/NotFoundModal';
import { InventoryTable } from './components/InventoryTable';

const STORAGE_KEY_BASE = 'depo_palet_pdf_overrides_v1';

type ViewMode = 'combined' | 'etap1' | 'etap2' | 'inventory';
type StatusFilter = 'all' | 'unblocked' | 'blocked_mixed';

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [uploadedSchema, setUploadedSchema] = useState<UploadedSchemaPayload | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const activeSchemaKey = uploadedSchema ? uploadedSchema.schemaId : 'default';

  const [customOverrides, setCustomOverrides] = useState<Record<string, BlueprintCell>>({});

  // Load any previously uploaded active PDF schema from the server on startup
  useEffect(() => {
    let cancelled = false;
    fetch('/api/schema/active')
      .then((r) => (r.ok ? r.json() : { active: null }))
      .then((data: { active?: UploadedSchemaPayload | null }) => {
        if (!cancelled && data?.active) {
          setUploadedSchema(data.active);
        }
      })
      .catch(() => {
        // fallback silently to built-in schema
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load cell overrides keyed by the active schema ID
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_BASE}:${activeSchemaKey}`);
      setCustomOverrides(saved ? JSON.parse(saved) : {});
    } catch {
      setCustomOverrides({});
    }
  }, [activeSchemaKey]);

  useEffect(() => {
    try {
      localStorage.setItem(
        `${STORAGE_KEY_BASE}:${activeSchemaKey}`,
        JSON.stringify(customOverrides),
      );
    } catch {
      // ignore quota issues
    }
  }, [activeSchemaKey, customOverrides]);

  const schemaPages: SchemaPageInfo[] = useMemo(() => {
    return uploadedSchema ? uploadedSchema.pages : DEFAULT_PDF_PAGES;
  }, [uploadedSchema]);

  const allPdfCells = useMemo(() => {
    const base = uploadedSchema ? uploadedSchema.cells : buildAllPdfCells();
    return base.map((c) => customOverrides[c.id] || c);
  }, [uploadedSchema, customOverrides]);

  // Dynamic quick search examples drawn from the active schema's actual lots/denyes
  const quickSearchExamples = useMemo(() => {
    const specs: string[] = [];
    const lots: string[] = [];
    for (const c of allPdfCells) {
      if (c.category !== 'empty' && c.category !== 'door') {
        if (c.spec && !specs.includes(c.spec) && specs.length < 3) specs.push(c.spec);
        if (
          c.lot &&
          c.lot !== 'KARIŞIK' &&
          !c.lot.includes('/') &&
          !lots.includes(c.lot) &&
          lots.length < 3
        ) {
          lots.push(c.lot);
        }
      }
    }
    return [...specs, ...lots];
  }, [allPdfCells]);

  const [viewMode, setViewMode] = useState<ViewMode>('combined');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedCell, setSelectedCell] = useState<BlueprintCell | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [addressCardCell, setAddressCardCell] = useState<BlueprintCell | null>(null);
  const [notFoundModalQuery, setNotFoundModalQuery] = useState<string | null>(null);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [zoom, setZoom] = useState<number>(1);

  const cellRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === '/' && document.activeElement?.tagName !== 'INPUT') ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const registerCellRef = useCallback((id: string, el: HTMLButtonElement | null) => {
    cellRefs.current[id] = el;
  }, []);

  const matchesCategoryFilter = useCallback(
    (cell: BlueprintCell) => {
      if (statusFilter === 'all') return true;
      if (statusFilter === 'unblocked') return cell.category === 'unblocked';
      if (statusFilter === 'blocked_mixed') {
        return cell.category === 'blocked' || cell.category === 'mixed';
      }
      return true;
    },
    [statusFilter],
  );

  const hasSearch = searchQuery.trim().length > 0;
  const hasActiveFilter = hasSearch || statusFilter !== 'all';

  const matchedCells = useMemo(() => {
    if (!hasActiveFilter) return [];
    return allPdfCells.filter((cell) => {
      if (!matchesCategoryFilter(cell)) return false;
      if (hasSearch) {
        return matchesSearch(cell, searchQuery);
      }
      return cell.category !== 'empty' && cell.category !== 'door';
    });
  }, [allPdfCells, hasActiveFilter, hasSearch, searchQuery, matchesCategoryFilter]);

  const matchedIds = useMemo(() => new Set(matchedCells.map((c) => c.id)), [matchedCells]);

  const centerBlueprintOnCell = useCallback((cellId: string) => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        const cellEl = cellRefs.current[cellId];
        const container = scrollContainerRef.current;
        if (!cellEl) return;

        if (container) {
          const cRect = container.getBoundingClientRect();
          const eRect = cellEl.getBoundingClientRect();
          const targetLeft =
            container.scrollLeft + (eRect.left - cRect.left) - cRect.width / 2 + eRect.width / 2;
          const targetTop =
            container.scrollTop + (eRect.top - cRect.top) - cRect.height / 2 + eRect.height / 2;

          container.scrollTo({
            left: Math.max(0, targetLeft),
            top: Math.max(0, targetTop),
            behavior: 'smooth',
          });
        }
        cellEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }, 100);
    });
  }, []);

  const zoomAndFocusCell = useCallback(
    (cell: BlueprintCell, targetZoom = 2.4) => {
      setSelectedCell(cell);
      setZoom((prev) => Math.max(prev, targetZoom));

      if (viewMode === 'inventory') {
        setViewMode('combined');
      } else if (viewMode === 'etap1' && cell.etap !== 1) {
        setViewMode('combined');
      } else if (viewMode === 'etap2' && cell.etap !== 2) {
        setViewMode('combined');
      }

      centerBlueprintOnCell(cell.id);
    },
    [viewMode, centerBlueprintOnCell],
  );

  const runSearchAndZoom = useCallback(
    (overrideQuery?: string) => {
      const q = (overrideQuery ?? searchQuery).trim();
      if (!q) {
        setZoom(1);
        setSelectedCell(null);
        setNotFoundModalQuery(null);
        return;
      }

      const found = allPdfCells.filter(
        (c) => matchesCategoryFilter(c) && matchesSearch(c, q),
      );
      setActiveMatchIdx(0);

      if (found.length > 0) {
        setNotFoundModalQuery(null);
        const isSmallScreen = typeof window !== 'undefined' && window.innerWidth < 640;
        zoomAndFocusCell(found[0], isSmallScreen ? 2.6 : 2.2);
      } else {
        setSelectedCell(null);
        setZoom(1);
        setNotFoundModalQuery(q);
      }
    },
    [searchQuery, allPdfCells, matchesCategoryFilter, zoomAndFocusCell],
  );

  useEffect(() => {
    if (activeMatchIdx >= matchedCells.length) {
      setActiveMatchIdx(0);
    }
  }, [matchedCells.length, activeMatchIdx]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    searchInputRef.current?.blur();
    runSearchAndZoom();
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setActiveMatchIdx(0);
    setSelectedCell(null);
    setMobileSheetOpen(false);
    setNotFoundModalQuery(null);
    setZoom(1);
  };

  const handleStepMatch = (dir: -1 | 1) => {
    if (matchedCells.length === 0) return;
    const nextIdx = (activeMatchIdx + dir + matchedCells.length) % matchedCells.length;
    setActiveMatchIdx(nextIdx);
    const isSmallScreen = typeof window !== 'undefined' && window.innerWidth < 640;
    zoomAndFocusCell(matchedCells[nextIdx], isSmallScreen ? 2.6 : 2.2);
  };

  const handleOpenAddressCard = (cellOverride?: BlueprintCell | null) => {
    const target =
      cellOverride ||
      selectedCell ||
      (matchedCells.length > 0 ? matchedCells[activeMatchIdx] || matchedCells[0] : null);
    if (target) {
      setSelectedCell(target);
      setMobileSheetOpen(false);
      setAddressCardCell(target);
    }
  };

  const handleSelectCell = (cell: BlueprintCell) => {
    setSelectedCell(cell);
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      setMobileSheetOpen(true);
    }
  };

  const handleSaveCell = (updated: BlueprintCell) => {
    setCustomOverrides((prev) => ({
      ...prev,
      [updated.id]: updated,
    }));
    setSelectedCell(updated);
  };

  const handleResetCell = (cellId: string) => {
    setCustomOverrides((prev) => {
      const next = { ...prev };
      delete next[cellId];
      return next;
    });
    const sourceCells = uploadedSchema ? uploadedSchema.cells : INITIAL_OCCUPIED_CELLS;
    const original = sourceCells.find((c) => c.id === cellId);
    setSelectedCell(original || null);
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setUploadError('Lütfen yalnızca PDF formatında (.pdf) şema dosyası yükleyin.');
      return;
    }

    setIsUploading(true);
    setUploadError(null);

    try {
      const pdfBase64 = await readFileAsBase64(file);
      const response = await fetch('/api/schema/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          pdfBase64,
        }),
      });

      const data = (await response.json()) as {
        active?: UploadedSchemaPayload;
        error?: string;
      };

      if (!response.ok || !data.active) {
        throw new Error(data.error || 'PDF şeması yüklenemedi.');
      }

      setUploadedSchema(data.active);
      setSearchQuery('');
      setSelectedCell(null);
      setAddressCardCell(null);
      setNotFoundModalQuery(null);
      setViewMode('combined');
      setZoom(1);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'PDF yüklenirken hata oluştu.';
      setUploadError(message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleRevertDefaultSchema = async () => {
    try {
      await fetch('/api/schema/active', { method: 'DELETE' });
    } catch {
      // ignore
    }
    setUploadedSchema(null);
    setSearchQuery('');
    setSelectedCell(null);
    setAddressCardCell(null);
    setNotFoundModalQuery(null);
    setViewMode('combined');
    setZoom(1);
  };

  const stats = useMemo(() => {
    let totalPallets = 0;
    let occupiedBays = 0;
    for (const c of allPdfCells) {
      if (c.category !== 'empty' && c.category !== 'door') {
        occupiedBays += 1;
        totalPallets += c.pallets || 0;
      }
    }
    return { totalPallets, occupiedBays };
  }, [allPdfCells]);

  const activeCardTarget =
    selectedCell || (matchedCells.length > 0 ? matchedCells[activeMatchIdx] || matchedCells[0] : null);

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f5f8] text-slate-900">
      {/* Hidden file input for PDF schema uploads */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handlePdfUpload}
        className="hidden"
      />

      {/* Top Bar Contract: Brand wordmark — Nav Links — 1 Primary Action */}
      <header className="no-print bg-white border-b border-slate-200 px-4 sm:px-8 py-2.5 sm:py-3.5 flex items-center justify-between gap-4 sm:gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setViewMode('combined');
          }}
          className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          Ambar Palet Yerleşimi
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {(
            [
              { id: 'combined', label: 'Tüm PDF Şeması' },
              { id: 'etap1', label: '1. Etap (A-E)' },
              { id: 'etap2', label: '2. Etap (F-M)' },
              { id: 'inventory', label: 'Palet Listesi' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id)}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors border-b-2 ${
                viewMode === tab.id
                  ? 'text-slate-900 border-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg sm:rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isUploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            {isUploading ? 'PDF İşleniyor...' : 'Güncel PDF Yükle'}
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-8 pt-3 sm:pt-4 pb-20 md:pb-6 space-y-3 sm:space-y-4">
        {/* Upload Progress / Active Custom Schema / Error Notice */}
        {(isUploading || uploadError || uploadedSchema) && (
          <div className="no-print space-y-2">
            {isUploading && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex items-center gap-3 text-sm text-amber-950">
                <Loader2 className="w-4.5 h-4.5 animate-spin text-amber-700 shrink-0" />
                <span>
                  Güncel PDF şeması yükleniyor, sayfalar dönüştürülüyor ve palet adresleri
                  okunuyor. Lütfen bekleyin...
                </span>
              </div>
            )}

            {uploadError && (
              <div className="bg-red-50 border border-red-300 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm text-red-900">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4.5 h-4.5 text-red-700 shrink-0" />
                  <span>{uploadError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setUploadError(null)}
                  aria-label="Hata mesajını kapat"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center text-red-700 hover:text-red-950"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {uploadedSchema && !isUploading && (
              <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span className="truncate">
                    Aktif Güncel Şema:{' '}
                    <strong className="font-mono-tabular text-slate-950">
                      {uploadedSchema.fileName}
                    </strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleRevertDefaultSchema}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-950 underline whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Varsayılan Şemaya Dön
                </button>
              </div>
            )}
          </div>
        )}

        {/* Search Bar + Mobile-Friendly Touch Controls */}
        <section className="no-print bg-white border border-slate-200 rounded-xl sm:rounded-lg p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 sm:gap-3">
            <form
              onSubmit={handleSearchSubmit}
              className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4.5 h-4.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="search"
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSearchQuery(val);
                    if (!val.trim()) {
                      setZoom(1);
                      setNotFoundModalQuery(null);
                    }
                  }}
                  placeholder="Denye (150/48), lot (31787) veya adres (D15)..."
                  aria-label="Denye, lot no veya palet adresi ara"
                  className="w-full min-h-[44px] pl-10 pr-11 py-2.5 text-base sm:text-sm bg-slate-50 border border-slate-300 rounded-lg sm:rounded-md text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-amber-600 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    aria-label="Aramayı temizle"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-lg sm:rounded-md bg-amber-600 text-white hover:bg-amber-700 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
                >
                  <MapPin className="w-4 h-4" />
                  Bul ve Zoomla
                </button>

                <button
                  type="button"
                  disabled={!activeCardTarget}
                  onClick={() => handleOpenAddressCard()}
                  className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-lg sm:rounded-md border transition-all whitespace-nowrap ${
                    activeCardTarget
                      ? 'bg-slate-900 border-slate-900 text-white hover:bg-slate-800 active:scale-[0.98] cursor-pointer'
                      : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  Adres Kartı Ver
                </button>
              </div>
            </form>

            {/* Filter & Zoom & Print Controls */}
            <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2 shrink-0">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg sm:rounded-md overflow-x-auto">
                {(
                  [
                    { id: 'all', label: 'Tümü' },
                    { id: 'unblocked', label: 'Blokesiz' },
                    { id: 'blocked_mixed', label: 'Blokeli' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`min-h-[36px] sm:min-h-[30px] px-3 sm:px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      statusFilter === f.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {viewMode !== 'inventory' && (
                <div className="flex items-center border border-slate-200 rounded-lg sm:rounded-md bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.25).toFixed(2)))}
                    aria-label="Uzaklaştır"
                    className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-50 border-r border-slate-200"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    className="min-h-[40px] sm:min-h-[34px] px-2.5 font-mono-tabular text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    title="Ekrana sığdır (%100)"
                  >
                    %{Math.round(zoom * 100)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(3.0, +(z + 0.3).toFixed(2)))}
                    aria-label="Yakınlaştır"
                    className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-50 border-l border-slate-200"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => window.print()}
                aria-label="Şemayı Yazdır"
                className="hidden sm:inline-flex min-h-[34px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Yazdır
              </button>
            </div>
          </div>

          {/* Quick Search Examples & Unboxed Metadata */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 max-w-full">
              <span className="text-slate-500 shrink-0 mr-1">Örnek:</span>
              {quickSearchExamples.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => {
                    setSearchQuery(ex);
                    runSearchAndZoom(ex);
                  }}
                  className={`min-h-[34px] sm:min-h-[26px] font-mono-tabular px-2.5 sm:px-2 py-1 rounded-md border text-xs transition-colors whitespace-nowrap shrink-0 ${
                    searchQuery.toUpperCase() === ex.toUpperCase()
                      ? 'bg-amber-600 border-amber-600 text-white font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {ex}
                </button>
              ))}
            </div>

            <div className="hidden sm:flex items-center gap-2 text-slate-500 font-mono-tabular shrink-0">
              <span>{stats.occupiedBays} palet adresi</span>
              <span aria-hidden="true">·</span>
              <span>{stats.totalPallets.toLocaleString('tr-TR')} palet</span>
            </div>
          </div>

          {/* Inline Match / Not Found Strip */}
          {hasActiveFilter && (
            <div className="pt-2.5 border-t border-slate-200">
              {matchedCells.length === 0 ? (
                <div className="flex items-center justify-between gap-3 bg-amber-50 border border-amber-300 rounded-lg px-3.5 py-2.5">
                  <div className="flex items-center gap-2 text-sm text-amber-950">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      <strong className="font-mono-tabular">{searchQuery || 'Seçili filtre'}</strong>{' '}
                      — <strong>Depoda bulunamadı.</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="min-h-[36px] px-2 text-xs font-semibold text-amber-900 hover:text-amber-950 underline whitespace-nowrap shrink-0"
                  >
                    Temizle
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 max-w-full">
                    <span className="text-xs font-semibold text-amber-800 shrink-0">
                      {matchedCells.length} konum:
                    </span>
                    {matchedCells.map((cell, idx) => (
                      <button
                        key={`${cell.etap}-${cell.id}`}
                        type="button"
                        onClick={() => {
                          setActiveMatchIdx(idx);
                          const isSmallScreen =
                            typeof window !== 'undefined' && window.innerWidth < 640;
                          zoomAndFocusCell(cell, isSmallScreen ? 2.6 : 2.2);
                        }}
                        className={`min-h-[38px] sm:min-h-[30px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs transition-colors whitespace-nowrap shrink-0 ${
                          selectedCell?.id === cell.id
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-amber-50 border-amber-300 text-slate-900 hover:bg-amber-100'
                        }`}
                      >
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="font-mono-tabular font-bold">{cell.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{cell.etap}. Etap</span>
                        {cell.spec && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">{cell.spec}</span>
                          </>
                        )}
                        {cell.lot && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">Lot {cell.lot}</span>
                          </>
                        )}
                      </button>
                    ))}
                  </div>

                  {matchedCells.length > 1 && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStepMatch(-1)}
                        aria-label="Önceki konum"
                        className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center border border-slate-200 rounded-md hover:bg-slate-100 text-slate-700"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="font-mono-tabular text-xs text-slate-600 px-1.5">
                        {activeMatchIdx + 1} / {matchedCells.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStepMatch(1)}
                        aria-label="Sonraki konum"
                        className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center border border-slate-200 rounded-md hover:bg-slate-100 text-slate-700"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Main Content: Exact PDF Blueprint + Desktop Side Inspector */}
        <div className="flex flex-col xl:flex-row items-start gap-5">
          <div className="flex-1 min-w-0 w-full">
            {viewMode === 'inventory' ? (
              <InventoryTable
                cells={hasActiveFilter ? matchedCells : allPdfCells}
                onLocateCell={(cell) => {
                  const isSmallScreen =
                    typeof window !== 'undefined' && window.innerWidth < 640;
                  zoomAndFocusCell(cell, isSmallScreen ? 2.6 : 2.2);
                }}
              />
            ) : (
              <PdfBlueprintViewer
                etapView={viewMode}
                schemaPages={schemaPages}
                allCells={allPdfCells}
                matchedIds={matchedIds}
                hasActiveSearch={hasActiveFilter}
                selectedCellId={selectedCell?.id || null}
                zoom={zoom}
                onSelectCell={handleSelectCell}
                registerCellRef={registerCellRef}
                scrollContainerRef={scrollContainerRef}
              />
            )}
          </div>

          {/* Desktop sticky detail sidebar */}
          <div className="no-print hidden xl:block w-80 shrink-0 sticky top-5">
            <CellDetailPanel
              cell={selectedCell}
              onClose={() => setSelectedCell(null)}
              onSaveCell={handleSaveCell}
              onResetCell={handleResetCell}
              isCustomized={Boolean(selectedCell && customOverrides[selectedCell.id])}
              onFocusOnMap={(cell) => zoomAndFocusCell(cell, 2.2)}
              onOpenAddressCard={(cell) => handleOpenAddressCard(cell)}
            />
          </div>
        </div>
      </main>

      {/* Mobile Bottom Sheet when tapping a cell on phones */}
      {mobileSheetOpen && selectedCell && (
        <div
          className="no-print xl:hidden fixed inset-0 z-40 flex items-end bg-slate-950/45 backdrop-blur-[1px]"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="w-full max-h-[82vh] overflow-y-auto bg-white rounded-t-2xl shadow-2xl pb-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-3" />
            <div className="px-4 pb-2">
              <CellDetailPanel
                cell={selectedCell}
                onClose={() => setMobileSheetOpen(false)}
                onSaveCell={handleSaveCell}
                onResetCell={handleResetCell}
                isCustomized={Boolean(selectedCell && customOverrides[selectedCell.id])}
                onFocusOnMap={(cell) => {
                  setMobileSheetOpen(false);
                  zoomAndFocusCell(cell, 2.6);
                }}
                onOpenAddressCard={(cell) => handleOpenAddressCard(cell)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Fixed Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobil Görünüm Sekmeleri"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 items-center"
      >
        {(
          [
            { id: 'combined', label: 'Tümü', icon: Layers },
            { id: 'etap1', label: '1. Etap', icon: Grid },
            { id: 'etap2', label: '2. Etap', icon: Grid },
            { id: 'inventory', label: 'Liste', icon: List },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = viewMode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setViewMode(item.id)}
              className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-amber-700 font-semibold' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Depoda Bulunamadı Uyarı Mesaj Kutusu */}
      <NotFoundModal
        query={notFoundModalQuery}
        onClose={() => setNotFoundModalQuery(null)}
        onClearAndClose={handleClearSearch}
      />

      {/* Palet Adres Kartı Modal */}
      <AddressCardModal
        cell={addressCardCell}
        matchedCells={matchedCells}
        onClose={() => setAddressCardCell(null)}
        onSelectCell={(c) => {
          setAddressCardCell(c);
          setSelectedCell(c);
        }}
        onLocateOnMap={(c) => {
          const isSmallScreen = typeof window !== 'undefined' && window.innerWidth < 640;
          zoomAndFocusCell(c, isSmallScreen ? 2.6 : 2.2);
        }}
      />
    </div>
  );
}
