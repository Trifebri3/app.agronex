import { useEffect, useId, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function BottomSheet({ open, onClose, title, subtitle, children }: BottomSheetProps) {
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={subtitle ? descId : undefined}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[3px] animate-backdrop"
      />

      {/* Native Sheet (HP) / iPadOS Centered Popover Card (md+) */}
      <div className="relative z-10 w-full sm:max-w-lg md:max-w-xl bg-white rounded-t-[28px] sm:rounded-[28px] border-t sm:border border-slate-200/90 shadow-2xl max-h-[88dvh] flex flex-col animate-sheet-up">
        {/* Mobile native drag indicator */}
        <div className="sm:hidden flex justify-center pt-3 pb-1 shrink-0" aria-hidden="true">
          <div className="w-11 h-1.5 rounded-full bg-slate-300" />
        </div>

        {/* Sticky Sheet Header */}
        <div className="px-5 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight leading-snug">
              {title}
            </h2>
            {subtitle && (
              <p id={descId} className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela"
            className="w-11 h-11 rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-slate-950 flex items-center justify-center shrink-0 tap-scale cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Sheet Content */}
        <div className="p-5 sm:p-6 overflow-y-auto overscroll-contain pb-safe">{children}</div>
      </div>
    </div>
  );
}
