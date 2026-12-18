import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface NotFoundModalProps {
  query: string | null;
  onClose: () => void;
  onClearAndClose: () => void;
}

export const NotFoundModal: React.FC<NotFoundModalProps> = ({
  query,
  onClose,
  onClearAndClose,
}) => {
  if (!query) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="not-found-title"
      aria-describedby="not-found-desc"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-white border border-amber-300 rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-5 pb-4 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 id="not-found-title" className="text-base font-bold text-slate-950">
                Depoda Bulunamadı
              </h2>
              <p id="not-found-desc" className="text-sm text-slate-600 mt-1 leading-relaxed">
                Aradığınız{' '}
                <strong className="font-mono-tabular text-slate-950">&ldquo;{query}&rdquo;</strong>{' '}
                denye veya lot numarasına ait palet depoda bulunamadı.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Uyarıyı kapat"
            className="min-w-[44px] min-h-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pb-5 pt-2 flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={onClearAndClose}
            className="flex-1 min-h-[44px] px-4 py-2.5 text-sm font-semibold rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition-colors"
          >
            Aramayı Temizle
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] px-4 py-2.5 text-sm font-medium rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Tamam
          </button>
        </div>
      </div>
    </div>
  );
};
