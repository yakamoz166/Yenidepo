import React, { useState, useEffect } from 'react';
import { X, Edit3, RotateCcw, MapPin, Check, Trash2, CreditCard } from 'lucide-react';
import { BlueprintCell, CellCategory } from '../data/warehouseData';

interface CellDetailPanelProps {
  cell: BlueprintCell | null;
  onClose: () => void;
  onSaveCell: (updated: BlueprintCell) => void;
  onResetCell: (cellId: string) => void;
  isCustomized: boolean;
  onFocusOnMap: (cell: BlueprintCell) => void;
  onOpenAddressCard: (cell: BlueprintCell) => void;
}

export const CellDetailPanel: React.FC<CellDetailPanelProps> = ({
  cell,
  onClose,
  onSaveCell,
  onResetCell,
  isCustomized,
  onFocusOnMap,
  onOpenAddressCard,
}) => {
  const [editing, setEditing] = useState(false);
  const [category, setCategory] = useState<CellCategory>('unblocked');
  const [spec, setSpec] = useState('');
  const [lot, setLot] = useState('');
  const [palletText, setPalletText] = useState('');
  const [statusText, setStatusText] = useState('blokesiz');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!cell) return;
    setEditing(false);
    setCategory(cell.category === 'empty' ? 'unblocked' : cell.category);
    setSpec(cell.spec || '');
    setLot(cell.lot || '');
    setPalletText(cell.palletText || '');
    setStatusText(cell.statusText || (cell.category === 'blocked' ? 'BLOKELİ' : 'blokesiz'));
    setNote(cell.note || '');
  }, [cell]);

  if (!cell) {
    return (
      <aside className="bg-white border border-slate-200 rounded-lg p-5 text-slate-600">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Hücre Detayı</h2>
        </div>
        <p className="text-sm leading-relaxed text-slate-500">
          Şemadaki herhangi bir hücreye tıklayarak palet ölçüsünü, lot numarasını, palet adedini ve
          blokaj durumunu görüntüleyebilir veya düzenleyebilirsiniz.
        </p>
        <div className="mt-5 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 bg-[#c5d8c4] border border-[#2d402f] inline-block shrink-0" />
            <span>Blokesiz palet alanı</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 bg-[#decbb0] border border-[#5a4227] inline-block shrink-0" />
            <span>Blokeli veya karışık lot alanı</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 cad-hatch-blue border border-[#2b4c7e] inline-block shrink-0" />
            <span>Giriş / geçiş kapısı</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 bg-[#fbfcfd] border border-dashed border-slate-400 inline-block shrink-0" />
            <span>Boş kolon arası hücre</span>
          </div>
        </div>
      </aside>
    );
  }

  const axisRangeText =
    cell.colSpan > 1
      ? `${cell.colStart} – ${cell.colStart - cell.colSpan + 1} aks aralığı`
      : `${cell.colStart}. aks`;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedNum = parseInt(palletText.replace(/\D/g, ''), 10);
    onSaveCell({
      ...cell,
      category,
      spec: spec.trim() || undefined,
      lot: lot.trim() || undefined,
      palletText: palletText.trim() || undefined,
      pallets: Number.isFinite(parsedNum) ? parsedNum : undefined,
      statusText:
        category === 'empty'
          ? undefined
          : statusText.trim() || (category === 'blocked' ? 'BLOKELİ' : 'blokesiz'),
      note: note.trim() || undefined,
      extraLines: undefined,
    });
    setEditing(false);
  };

  const handleClearCell = () => {
    onSaveCell({
      id: cell.id,
      etap: cell.etap,
      row: cell.row,
      colStart: cell.colStart,
      colSpan: cell.colSpan,
      code: cell.code,
      category: 'empty',
    });
    setEditing(false);
  };

  return (
    <aside className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
        <div>
          <div className="text-xs text-slate-500 font-medium">
            {cell.etap}. Etap · {cell.row} Sırası · {axisRangeText}
          </div>
          <h2 className="font-mono-tabular text-xl font-bold text-slate-900 mt-0.5">
            {cell.code}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Detayı kapat"
          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {!editing ? (
        <div className="mt-4 space-y-4">
          {cell.category === 'empty' ? (
            <div className="py-3 text-sm text-slate-600">
              Bu kolon arası hücre şu anda <strong className="text-slate-900">boş</strong> görünüyor.
            </div>
          ) : cell.category === 'door' ? (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Alan Tipi</span>
                <span className="font-semibold text-[#173056]">{cell.doorLabel}</span>
              </div>
              {cell.note && (
                <div className="flex justify-between py-1.5 border-b border-slate-100 gap-4">
                  <span className="text-slate-500 shrink-0">Açıklama</span>
                  <span className="text-slate-800 text-right">{cell.note}</span>
                </div>
              )}
            </div>
          ) : (
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-2 flex items-center justify-between gap-2">
                <dt className="text-slate-500">Denye</dt>
                <dd className="font-mono-tabular font-bold text-slate-900">{cell.spec || '—'}</dd>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <dt className="text-slate-500">Lot No</dt>
                <dd className="font-mono-tabular font-semibold text-slate-900">
                  {cell.lot || '—'}
                </dd>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <dt className="text-slate-500">Palet Adedi</dt>
                <dd className="font-mono-tabular font-semibold text-slate-900">
                  {cell.palletText || (cell.pallets ? `${cell.pallets} plt` : '—')}
                </dd>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <dt className="text-slate-500">Durum</dt>
                <dd
                  className={`font-semibold ${
                    cell.category === 'unblocked'
                      ? 'text-emerald-700'
                      : cell.category === 'blocked'
                        ? 'text-amber-800'
                        : 'text-amber-700'
                  }`}
                >
                  {cell.statusText || '—'}
                </dd>
              </div>
              {cell.extraLines && cell.extraLines.length > 0 && (
                <div className="py-2 flex items-start justify-between gap-2">
                  <dt className="text-slate-500 shrink-0">Şema Notları</dt>
                  <dd className="font-mono-tabular text-right text-slate-800">
                    {cell.extraLines.join(' · ')}
                  </dd>
                </div>
              )}
              {cell.note && (
                <div className="py-2 flex items-start justify-between gap-2">
                  <dt className="text-slate-500 shrink-0">Not</dt>
                  <dd className="text-right text-slate-700">{cell.note}</dd>
                </div>
              )}
            </dl>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenAddressCard(cell)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <CreditCard className="w-3.5 h-3.5" />
              Adres Kartı Ver
            </button>
            <button
              type="button"
              onClick={() => onFocusOnMap(cell)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <MapPin className="w-3.5 h-3.5" />
              Zoomla
            </button>
            {cell.category !== 'door' && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
                {cell.category === 'empty' ? 'Palet Ata' : 'Düzenle'}
              </button>
            )}
            {isCustomized && (
              <button
                type="button"
                onClick={() => onResetCell(cell.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Şema Orijinaline Dön
              </button>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={handleSave} className="mt-4 space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Durum / Tip</label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
              {(
                [
                  { val: 'unblocked', label: 'Blokesiz' },
                  { val: 'blocked', label: 'Blokeli' },
                  { val: 'mixed', label: 'Karışık' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => {
                    setCategory(opt.val);
                    setStatusText(
                      opt.val === 'unblocked'
                        ? 'blokesiz'
                        : opt.val === 'blocked'
                          ? 'BLOKELİ'
                          : 'karışık',
                    );
                  }}
                  className={`py-1.5 text-xs font-medium rounded transition-colors ${
                    category === opt.val
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Denye (ör. 150/48)
            </label>
            <input
              type="text"
              value={spec}
              onChange={(e) => setSpec(e.target.value)}
              placeholder="150/48"
              className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Lot No</label>
              <input
                type="text"
                value={lot}
                onChange={(e) => setLot(e.target.value)}
                placeholder="31787"
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Palet Adedi</label>
              <input
                type="text"
                value={palletText}
                onChange={(e) => setPalletText(e.target.value)}
                placeholder="183 plt"
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Not (İsteğe bağlı)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Özel not..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                Kaydet
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-3 py-2 text-xs font-medium rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                İptal
              </button>
            </div>
            {cell.category !== 'empty' && (
              <button
                type="button"
                onClick={handleClearCell}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-md text-red-700 hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hücreyi Boşalt
              </button>
            )}
          </div>
        </form>
      )}
    </aside>
  );
};
