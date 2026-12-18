import React, { useEffect, useState } from 'react';
import { BlueprintCell, SchemaPageInfo, getCellPdfBoxPct } from '../data/warehouseData';

interface PdfBlueprintViewerProps {
  etapView: 'combined' | 'etap1' | 'etap2';
  schemaPages: SchemaPageInfo[];
  allCells: BlueprintCell[];
  matchedIds: Set<string>;
  hasActiveSearch: boolean;
  selectedCellId: string | null;
  zoom: number;
  onSelectCell: (cell: BlueprintCell) => void;
  registerCellRef: (id: string, el: HTMLButtonElement | null) => void;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
}

export const PdfBlueprintViewer: React.FC<PdfBlueprintViewerProps> = ({
  etapView,
  schemaPages,
  allCells,
  matchedIds,
  hasActiveSearch,
  selectedCellId,
  zoom,
  onSelectCell,
  registerCellRef,
  scrollContainerRef,
}) => {
  const [containerWidth, setContainerWidth] = useState<number>(1120);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const update = () => {
      const inner = Math.max(280, el.clientWidth - 28);
      setContainerWidth(Math.min(1120, inner));
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scrollContainerRef]);

  const pages = schemaPages.filter((p) => {
    if (etapView === 'combined') return true;
    if (etapView === 'etap1') return p.etap === 1;
    if (etapView === 'etap2') return p.etap === 2;
    return true;
  });

  const visiblePages = pages.length > 0 ? pages : schemaPages;
  const sheetWidth = Math.round(containerWidth * zoom);

  return (
    <div
      ref={scrollContainerRef}
      className="blueprint-scroll overflow-auto max-h-[72vh] sm:max-h-[78vh] bg-[#dfe5ee] border border-slate-300 rounded-xl p-2.5 sm:p-5 space-y-4 touch-pan-x touch-pan-y"
    >
      {visiblePages.map((page) => {
        const pageCells = allCells.filter((c) => c.etap === page.etap);
        const pageMatches = pageCells.filter((c) => matchedIds.has(c.id));
        const shouldDim = hasActiveSearch;

        return (
          <section
            key={`${page.etap}-${page.imgSrc}`}
            aria-label={page.title}
            className="bg-white border border-slate-400 shadow-sm mx-auto"
            style={{ width: `${sheetWidth}px` }}
          >
            <div className="no-print px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-800 truncate">{page.title}</span>
              <span className="font-mono-tabular shrink-0">
                {pageMatches.length > 0
                  ? `${pageMatches.length} eşleşme`
                  : hasActiveSearch
                    ? 'Eşleşme yok'
                    : 'Orijinal PDF'}
              </span>
            </div>

            <div className="relative w-full select-none">
              <img
                src={page.imgSrc}
                alt={page.title}
                referrerPolicy="no-referrer"
                draggable={false}
                className="block w-full h-auto"
              />

              {shouldDim && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full pointer-events-none z-10"
                >
                  <defs>
                    <mask id={`pdf-spotlight-mask-${page.etap}`}>
                      <rect x="0" y="0" width="100" height="100" fill="white" />
                      {pageMatches.map((cell) => {
                        const box = getCellPdfBoxPct(cell);
                        return (
                          <rect
                            key={cell.id}
                            x={box.left}
                            y={box.top}
                            width={box.width}
                            height={box.height}
                            fill="black"
                          />
                        );
                      })}
                    </mask>
                  </defs>
                  <rect
                    x="0"
                    y="0"
                    width="100"
                    height="100"
                    fill="rgba(15, 23, 42, 0.36)"
                    mask={`url(#pdf-spotlight-mask-${page.etap})`}
                  />
                </svg>
              )}

              <div className="absolute inset-0 z-20">
                {pageCells.map((cell) => {
                  const box = getCellPdfBoxPct(cell);
                  const isMatch = matchedIds.has(cell.id);
                  const isSelected = selectedCellId === cell.id;

                  return (
                    <button
                      key={`${page.etap}-${cell.id}`}
                      ref={(el) => registerCellRef(cell.id, el)}
                      type="button"
                      onClick={() => onSelectCell(cell)}
                      title={
                        cell.category === 'empty'
                          ? `${cell.code} — Boş Alan`
                          : cell.category === 'door'
                            ? `${cell.doorLabel} (${cell.code})`
                            : `${cell.code} · Denye: ${cell.spec || '-'} · Lot: ${cell.lot || '-'} · ${cell.statusText || ''}`
                      }
                      style={{
                        left: `${box.left}%`,
                        top: `${box.top}%`,
                        width: `${box.width}%`,
                        height: `${box.height}%`,
                      }}
                      className={`absolute transition-shadow duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                        isMatch
                          ? 'cell-search-match border-[3px] border-amber-500 bg-amber-400/10 z-30'
                          : isSelected
                            ? 'ring-3 ring-slate-950 bg-sky-500/10 z-30'
                            : 'hover:bg-sky-500/15 hover:ring-1 hover:ring-sky-700/60'
                      }`}
                    >
                      <span className="sr-only">{cell.code}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
};
