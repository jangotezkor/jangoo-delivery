import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { useBackLayer } from '../../hooks/useBackStack';

// Shared building blocks for the kitchen and courier portals.
// Spacing 4/8pt, card radius 16, button/input radius 12, tap targets >= 44px.

type Variant = 'primary' | 'secondary' | 'danger';

const VARIANT_CLASS: Record<Variant, string> = {
  primary: 'bg-brand-700 hover:bg-brand-800 text-white border border-transparent',
  secondary:
    'bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 border border-gray-300 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-800',
  danger: 'bg-red-700 hover:bg-red-800 text-white border border-transparent',
};

interface StaffButtonProps extends React.ComponentPropsWithRef<'button'> {
  variant?: Variant;
  loading?: boolean;
  icon?: React.ReactNode;
}

export const StaffButton: React.FC<StaffButtonProps> = ({
  variant = 'primary',
  loading = false,
  disabled,
  icon,
  className = '',
  children,
  type = 'button',
  ...rest
}) => (
  <button
    type={type}
    disabled={disabled || loading}
    aria-busy={loading || undefined}
    className={`min-h-[44px] px-4 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98] motion-reduce:active:scale-100 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${VARIANT_CLASS[variant]} ${className}`}
    {...rest}
  >
    {loading ? <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none shrink-0" aria-hidden="true" /> : icon}
    <span className="min-w-0">{children}</span>
  </button>
);

export const StaffCard: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className = '', children, ...rest }) => (
  <div
    className={`bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-4 ${className}`}
    {...rest}
  >
    {children}
  </div>
);

interface StaffToastProps {
  message: string | null;
  kind?: 'success' | 'error';
}

export const StaffToast: React.FC<StaffToastProps> = ({ message, kind = 'success' }) => {
  if (!message) return null;
  const isError = kind === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`fixed top-4 inset-x-4 mx-auto max-w-md z-[60] px-4 py-3 rounded-xl shadow-xl text-sm font-bold flex items-start gap-2 text-white ${
        isError ? 'bg-red-700' : 'bg-brand-700'
      }`}
    >
      {isError ? (
        <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
      )}
      <span className="min-w-0 break-words">{message}</span>
    </div>
  );
};

/** Shows a short-lived toast. `show` replaces the current one. */
export function useStaffToast(ms = 3500) {
  const [toast, setToast] = useState<{ message: string; kind: 'success' | 'error' } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = (message: string, kind: 'success' | 'error' = 'success') => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ message, kind });
    timer.current = setTimeout(() => setToast(null), ms);
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return { toast, show };
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message?: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  /** Return true to close the dialog; false keeps it open (e.g. the server refused). */
  onConfirm: () => Promise<boolean> | boolean;
  onClose: () => void;
  children?: React.ReactNode;
  confirmDisabled?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Bekor',
  danger = false,
  onConfirm,
  onClose,
  children,
  confirmDisabled = false,
}) => {
  const [running, setRunning] = useState(false);
  const runningRef = useRef(false);
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  // Back gesture / Escape close the dialog, but not while the request is in flight
  useBackLayer(open, () => {
    if (runningRef.current) return false;
    onClose();
    return true;
  });

  useEffect(() => {
    if (open) cancelRef.current?.focus();
  }, [open]);

  if (!open) return null;

  const run = async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    let ok = false;
    try {
      ok = await onConfirm();
    } catch {
      ok = false;
    } finally {
      runningRef.current = false;
      setRunning(false);
    }
    if (ok) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4"
      onClick={() => {
        if (!runningRef.current) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-sm max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-2xl p-4 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-bold">{title}</h3>
        {message && <div className="text-sm text-gray-700 dark:text-slate-300 break-words">{message}</div>}
        {children}
        <div className="grid grid-cols-2 gap-2">
          <StaffButton ref={cancelRef} variant="secondary" disabled={running} onClick={onClose}>
            {cancelLabel}
          </StaffButton>
          <StaffButton variant={danger ? 'danger' : 'primary'} loading={running} disabled={confirmDisabled} onClick={run}>
            {confirmLabel}
          </StaffButton>
        </div>
      </div>
    </div>
  );
};

interface StateProps {
  icon?: React.ReactNode;
  title: string;
  text?: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<StateProps> = ({ icon, title, text, action }) => (
  <StaffCard className="text-center py-8 space-y-2">
    {icon && (
      <div className="w-14 h-14 rounded-full bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 flex items-center justify-center mx-auto">
        {icon}
      </div>
    )}
    <p className="text-base font-bold text-gray-900 dark:text-white">{title}</p>
    {text && <p className="text-sm text-gray-600 dark:text-slate-400">{text}</p>}
    {action && <div className="pt-2 flex justify-center">{action}</div>}
  </StaffCard>
);

export const LoadingState: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div className="space-y-3" role="status" aria-label="Yuklanmoqda">
    {Array.from({ length: rows }).map((_, i) => (
      <div
        key={i}
        className="h-32 rounded-2xl bg-gray-200 dark:bg-slate-800 animate-pulse motion-reduce:animate-none"
      />
    ))}
  </div>
);

export const ErrorState: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <StaffCard role="alert" className="text-center py-8 space-y-2 border-red-300 dark:border-red-900">
    <AlertCircle className="w-8 h-8 mx-auto text-red-700 dark:text-red-400" aria-hidden="true" />
    <p className="text-base font-bold text-gray-900 dark:text-white">{message}</p>
    {onRetry && (
      <div className="pt-2 flex justify-center">
        <StaffButton variant="secondary" icon={<RefreshCw className="w-4 h-4" />} onClick={onRetry}>
          Qayta urinish
        </StaffButton>
      </div>
    )}
  </StaffCard>
);

/** 266 -> "4 soat 26 daq", 45 -> "45 daq". */
export function formatElapsed(minutes: number): string {
  if (minutes < 60) return `${minutes} daq`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} soat` : `${h} soat ${m} daq`;
}

/** "HH:MM" of a timestamp for the "Aloqa yo'q" banner. */
export function clockTime(ts: number | null): string {
  if (!ts) return '--:--';
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const OfflineBanner: React.FC<{ lastSyncAt: number | null }> = ({ lastSyncAt }) => (
  <div
    role="alert"
    className="mx-4 mt-3 px-4 py-3 rounded-xl bg-amber-100 dark:bg-amber-950 border border-amber-400 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-sm font-bold"
  >
    Aloqa yo'q, oxirgi yangilanish {clockTime(lastSyncAt)}
  </div>
);
