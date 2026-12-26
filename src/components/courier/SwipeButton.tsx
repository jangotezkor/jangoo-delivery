import React, { useState, useRef } from 'react';
import { ChevronRight, Check, Loader2 } from 'lucide-react';
import { useTelegram } from '../../hooks/useTelegram';
import { ConfirmDialog } from '../staff/StaffUi';

interface SwipeButtonProps {
  label: string;
  confirmedLabel?: string;
  /** Resolve true when the server accepted the action; false returns the handle to the start. */
  onConfirm: () => Promise<boolean>;
  disabled?: boolean;
}

const THUMB = 48; // px
const PAD = 4; // px
const CONFIRM_AT = 0.9;

/**
 * Swipe-to-confirm. A plain tap never confirms; only a drag past ~90% does.
 * Keyboard / screen reader: Enter or Space on the handle opens a confirmation dialog.
 */
export const SwipeButton: React.FC<SwipeButtonProps> = ({
  label,
  confirmedLabel = 'Bajarildi',
  onConfirm,
  disabled = false,
}) => {
  const { hapticImpact, hapticNotification } = useTelegram();
  const [progress, setProgress] = useState(0); // 0..1
  const [dragging, setDragging] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'busy' | 'done'>('idle');
  const [dialogOpen, setDialogOpen] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const startXRef = useRef(0);
  const maxRef = useRef(1);
  const progressRef = useRef(0);
  const busyRef = useRef(false);
  const draggingRef = useRef(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setProg = (p: number) => {
    progressRef.current = p;
    setProgress(p);
  };

  const run = async (): Promise<boolean> => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setPhase('busy');
    let ok = false;
    try {
      ok = await onConfirm();
    } catch {
      ok = false;
    }
    busyRef.current = false;
    if (ok) {
      setPhase('done');
      setProg(1);
      try {
        hapticNotification('success');
      } catch {
        /* not in Telegram */
      }
      resetTimer.current = setTimeout(() => {
        setPhase('idle');
        setProg(0);
      }, 1800);
    } else {
      setPhase('idle');
      setProg(0);
    }
    return ok;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || phase !== 'idle' || busyRef.current) return;
    const track = trackRef.current;
    if (!track) return;
    maxRef.current = Math.max(1, track.getBoundingClientRect().width - THUMB - PAD * 2);
    startXRef.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    setDragging(true);
    try {
      hapticImpact('light');
    } catch {
      /* not in Telegram */
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current) return;
    const delta = e.clientX - startXRef.current;
    setProg(Math.max(0, Math.min(1, delta / maxRef.current)));
  };

  const finishDrag = (confirm: boolean) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    if (confirm && progressRef.current >= CONFIRM_AT) {
      setProg(1);
      void run();
    } else {
      setProg(0); // tap, short drag or cancelled gesture: back to start
    }
  };

  const busy = phase === 'busy';
  const done = phase === 'done';
  const offset = progress * maxRef.current;

  return (
    <>
      <div
        ref={trackRef}
        className={`relative h-14 w-full rounded-2xl border select-none overflow-hidden bg-brand-50 dark:bg-brand-950 border-brand-700/50 ${
          disabled ? 'opacity-50' : ''
        }`}
      >
        <div
          className="absolute inset-y-0 left-0 bg-brand-700/20"
          style={{ width: `${PAD + THUMB + offset}px` }}
          aria-hidden="true"
        />
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none pl-14 pr-3">
          <span
            className={`text-sm font-bold text-brand-800 dark:text-brand-200 truncate transition-opacity ${
              progress > 0.4 && !done ? 'opacity-30' : 'opacity-100'
            }`}
          >
            {done ? confirmedLabel : busy ? 'Yuborilmoqda...' : label}
          </span>
        </div>
        <button
          type="button"
          disabled={disabled || busy || done}
          aria-label={`${label}. Surib yoki Enter bilan tasdiqlang`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => finishDrag(true)}
          onPointerCancel={() => finishDrag(false)}
          onLostPointerCapture={() => finishDrag(false)}
          // Assistive tech sends a click with detail 0 (no pointer): open the confirmation dialog
          onClick={(e) => {
            if (e.detail === 0 && !disabled && !busy && !done) setDialogOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (!disabled && !busy && !done) setDialogOpen(true);
            }
          }}
          style={{
            width: THUMB,
            height: THUMB,
            top: PAD,
            left: PAD,
            transform: `translateX(${offset}px)`,
            transition: dragging ? 'none' : 'transform 0.2s ease-out',
          }}
          className="absolute touch-none rounded-xl bg-brand-700 text-white flex items-center justify-center cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-900 dark:focus-visible:outline-brand-300 motion-reduce:transition-none"
        >
          {busy ? (
            <Loader2 className="w-5 h-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          ) : done ? (
            <Check className="w-5 h-5" aria-hidden="true" />
          ) : (
            <ChevronRight className="w-6 h-6" aria-hidden="true" />
          )}
        </button>
      </div>

      <ConfirmDialog
        open={dialogOpen}
        title="Tasdiqlaysizmi?"
        message={label}
        confirmLabel="Tasdiqlash"
        onConfirm={run}
        onClose={() => {
          setDialogOpen(false);
          if (resetTimer.current && phase !== 'done') clearTimeout(resetTimer.current);
        }}
      />
    </>
  );
};
