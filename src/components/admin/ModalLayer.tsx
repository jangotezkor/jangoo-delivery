import { useEffect, useRef } from 'react';
import { useBackLayer } from '../../hooks/useBackStack';

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

// Put inside a modal (as a child of its role="dialog" element).
// - the browser/Android back gesture, the Telegram back button and Escape close the modal, not the admin panel;
//   while a save is running (busy) the modal refuses to close;
// - focus moves to the dialog itself (not to an input, so a phone keyboard does not pop up), Tab cycles inside
//   the dialog, and focus returns to the control that opened it when the dialog closes.
export const ModalLayer = ({ onClose, busy = false }: { onClose: () => void; busy?: boolean }) => {
  useBackLayer(true, () => {
    if (busy) return false;
    onClose();
    return true;
  });

  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const dialog = marker.current?.parentElement;
    if (!dialog) return;
    const previous = document.activeElement as HTMLElement | null;
    dialog.tabIndex = -1;
    dialog.style.outline = 'none';
    dialog.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null);
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === dialog)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    dialog.addEventListener('keydown', onKey);
    return () => {
      dialog.removeEventListener('keydown', onKey);
      if (previous && document.contains(previous)) previous.focus({ preventScroll: true });
    };
  }, []);

  return <span ref={marker} hidden aria-hidden="true" />;
};
