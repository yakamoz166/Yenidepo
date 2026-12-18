import React from 'react';
import { MapPin } from 'lucide-react';
import { BlueprintCell } from '../data/warehouseData';

interface InventoryTableProps {
  cells: BlueprintCell[];
  onLocateCell: (cell: BlueprintCell) => void;
}

export const InventoryTable: React.FC<InventoryTableProps> = ({ cells, onLocateCell }) => {
  const occupied = cells.filter(
    (c) => c.category !== 'empty' && c.category !== 'door',
  );

  if (occupied.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
        <p className="text-sm text-slate-600">
          Arama veya filtre kriterine uyan palet kaydı bulunamadı.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="py-2.5 px-4">Etap</th>
              <th className="py-2.5 px-4">Hücre Kodu</th>
              <th className="py-2.5 px-4">Denye</th>
              <th className="py-2.5 px-4">Lot No</th>
              <th className="py-2.5 px-4 text-right">Palet Adedi</th>
              <th className="py-2.5 px-4">Durum</th>
              <th className="py-2.5 px-4 text-right">Konum</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {occupied.map((cell) => (
              <tr
                key={cell.id}
                onClick={() => onLocateCell(cell)}
                className="hover:bg-slate-50/90 cursor-pointer transition-colors"
              >
                <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                  {cell.etap}. Etap
                </td>
                <td className="py-2.5 px-4 font-mono-tabular font-bold text-slate-900 whitespace-nowrap">
                  {cell.code}
                </td>
                <td className="py-2.5 px-4 font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                  {cell.spec || '—'}
                </td>
                <td className="py-2.5 px-4 font-mono-tabular text-slate-700 whitespace-nowrap">
                  {cell.lot || '—'}
                  {cell.extraLines && cell.extraLines.length > 0 && (
                    <span className="text-xs text-slate-500 ml-2">
                      ({cell.extraLines.join(', ')})
                    </span>
                  )}
                </td>
                <td className="py-2.5 px-4 font-mono-tabular text-right font-medium text-slate-900 whitespace-nowrap">
                  {cell.palletText || (cell.pallets ? `${cell.pallets} plt` : '—')}
                </td>
                <td className="py-2.5 px-4 whitespace-nowrap">
                  <span
                    className={`text-xs font-semibold ${
                      cell.category === 'unblocked'
                        ? 'text-emerald-700'
                        : cell.category === 'blocked'
                          ? 'text-amber-800'
                          : 'text-amber-700'
                    }`}
                  >
                    {cell.statusText || '—'}
                  </span>
                </td>
                <td className="py-2.5 px-4 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onLocateCell(cell);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-100 transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Şemada Bul
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
