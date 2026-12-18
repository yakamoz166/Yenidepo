import React from 'react';
import { X, Printer, MapPin, ChevronLeft, ChevronRight, Package } from 'lucide-react';
import { BlueprintCell } from '../data/warehouseData';

interface AddressCardModalProps {
  cell: BlueprintCell | null;
  matchedCells: BlueprintCell[];
  onClose: () => void;
  onSelectCell: (cell: BlueprintCell) => void;
  onLocateOnMap: (cell: BlueprintCell) => void;
}

export const AddressCardModal: React.FC<AddressCardModalProps> = ({
  cell,
  matchedCells,
  onClose,
  onSelectCell,
  onLocateOnMap,
}) => {
  if (!cell) return null;

  const currentIdx = matchedCells.findIndex((c) => c.id === cell.id);
  const hasMultiple = matchedCells.length > 1 && currentIdx !== -1;

  const axisRange =
    cell.colSpan > 1
      ? `${cell.colStart} – ${cell.colStart - cell.colSpan + 1} Aks Aralığı`
      : `${cell.colStart}. Aks`;

  const statusTone =
    cell.category === 'unblocked'
      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
      : cell.category === 'blocked'
        ? 'bg-amber-50 border-amber-400 text-amber-950'
        : cell.category === 'mixed'
          ? 'bg-amber-50 border-amber-300 text-amber-900'
          : 'bg-slate-50 border-slate-200 text-slate-700';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Palet Adres Kartı — ${cell.code}`}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/55"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-slate-300 rounded-t-2xl sm:rounded-xl shadow-xl overflow-hidden max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="no-print px-5 py-3 bg-slate-900 text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-semibold tracking-tight">Palet Adres Kartı</h2>
          </div>

          <div className="flex items-center gap-1">
            {hasMultiple && (
              <div className="flex items-center gap-1 mr-1">
                <button
                  type="button"
                  onClick={() => {
                    const prev =
                      matchedCells[(currentIdx - 1 + matchedCells.length) % matchedCells.length];
                    onSelectCell(prev);
                  }}
                  aria-label="Önceki kart"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono-tabular text-xs text-slate-300">
                  {currentIdx + 1}/{matchedCells.length}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = matchedCells[(currentIdx + 1) % matchedCells.length];
                    onSelectCell(next);
                  }}
                  aria-label="Sonraki kart"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Kartı kapat"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Card Body */}
        <div className="p-5 sm:p-6 space-y-4">
          {/* Primary Address Block */}
          <div className="border-2 border-slate-900 rounded-lg p-4 bg-slate-50 flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-slate-500">Palet Adreslemesi</div>
              <div className="font-mono-tabular text-3xl font-bold text-slate-950 tracking-tight mt-0.5">
                {cell.code}
              </div>
              <div className="text-xs text-slate-600 mt-1">
                {cell.etap}. Etap · {cell.row} Sırası · {axisRange}
              </div>
            </div>

            {cell.category !== 'empty' && cell.category !== 'door' && (
              <div className={`px-3 py-2 border rounded-md text-right ${statusTone}`}>
                <div className="text-[11px] font-medium opacity-80">Durum</div>
                <div className="text-sm font-bold tracking-tight">
                  {cell.statusText || '—'}
                </div>
              </div>
            )}
          </div>

          {/* Pallet Details Grid */}
          {cell.category === 'empty' ? (
            <div className="p-4 border border-dashed border-slate-300 rounded-lg text-sm text-slate-600">
              Bu adres ({cell.code}) şemada şu an boş kolon aralığı olarak görünmektedir.
            </div>
          ) : cell.category === 'door' ? (
            <div className="p-4 border border-slate-200 rounded-lg text-sm text-slate-700 space-y-1">
              <div className="font-semibold text-slate-900">{cell.doorLabel}</div>
              <div>{cell.note || 'Depo geçiş kapısı'}</div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="border border-slate-200 rounded-lg p-3.5">
                <div className="text-xs text-slate-500">Denye</div>
                <div className="font-mono-tabular text-lg font-bold text-slate-900 mt-0.5">
                  {cell.spec || '—'}
                </div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3.5">
                <div className="text-xs text-slate-500">Lot Numarası</div>
                <div className="font-mono-tabular text-lg font-bold text-slate-900 mt-0.5 break-all">
                  {cell.lot || '—'}
                </div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3.5">
                <div className="text-xs text-slate-500">Palet Adedi</div>
                <div className="font-mono-tabular text-lg font-bold text-slate-900 mt-0.5">
                  {cell.palletText || (cell.pallets ? `${cell.pallets} plt` : '—')}
                </div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3.5">
                <div className="text-xs text-slate-500">Şema Konumu</div>
                <div className="font-mono-tabular text-sm font-semibold text-slate-900 mt-1">
                  {cell.etap}. Etap / {cell.row} Sırası
                </div>
              </div>
            </div>
          )}

          {cell.extraLines && cell.extraLines.length > 0 && (
            <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50">
              <div className="text-xs font-medium text-slate-500 mb-1.5">
                Ek Lot / Şema Bilgileri
              </div>
              <div className="font-mono-tabular text-sm text-slate-900 flex flex-wrap gap-x-4 gap-y-1">
                {cell.extraLines.map((line, i) => (
                  <span key={i}>{line}</span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="no-print px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onLocateOnMap(cell);
            }}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <MapPin className="w-4 h-4" />
            Şemada Konuma Zoomla
          </button>

          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Kartı Yazdır
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              Kapat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
