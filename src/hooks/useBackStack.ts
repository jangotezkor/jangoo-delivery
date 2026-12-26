import { useEffect, useRef } from 'react';
import { supports } from './useTelegram';

// One central "back" stack: Telegram's BackButton, the Android/browser back gesture and
// Escape all close the top-most open layer (modal / tab) instead of leaving the app.

type Layer = { close: () => void | boolean; priority: number };
const stack: Layer[] = [];
let armed = false; // our one sentinel history entry exists
let ignorePops = 0;
let installed = false;

function tgBack() {
  const tg = window.Telegram?.WebApp;
  return tg && supports(tg, '6.1') ? tg.BackButton : null;
}
function syncTg() {
  const b = tgBack();
  try {
    if (stack.length) b?.show();
    else b?.hide();
  } catch {
    /* old clients */
  }
}
function arm() {
  if (!armed) {
    history.pushState({ jgBack: 1 }, '');
    armed = true;
  }
}
function disarm() {
  if (armed) {
    armed = false;
    ignorePops++;
    history.back();
  }
}
let disarmQueued = false;
function scheduleDisarm() {
  if (disarmQueued) return;
  disarmQueued = true;
  queueMicrotask(() => {
    disarmQueued = false;
    if (!stack.length) disarm();
  });
}

function closeTop() {
  const top = stack.pop();
  // A layer may refuse to close (e.g. a payment in flight): it stays on the stack
  if (top && top.close() === false) stack.push(top);
  syncTg();
}

function onPop() {
  // browser / Android WebView back
  if (ignorePops > 0) {
    ignorePops--;
    // Trust the real history state: a layer may have opened before this pop arrived
    armed = history.state?.jgBack === 1;
    if (stack.length) arm();
    return;
  }
  armed = false;
  closeTop();
  if (stack.length) arm();
}
function onUiBack() {
  // Telegram BackButton, Escape
  closeTop();
  if (!stack.length) disarm();
}

function install() {
  if (installed) return;
  installed = true;
  // After a reload the sentinel entry may already be the current one
  armed = history.state?.jgBack === 1;
  window.addEventListener('popstate', onPop);
  try {
    tgBack()?.onClick(onUiBack);
  } catch {
    /* old clients */
  }
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && stack.length) {
      e.preventDefault();
      onUiBack();
    }
  });
}

/** While `open` is true, system back / Escape / Telegram BackButton call `onClose` (top-most layer first). */
export function useBackLayer(open: boolean, onClose: () => void | boolean, priority = 1) {
  const ref = useRef(onClose);
  useEffect(() => {
    ref.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    install();
    const layer: Layer = { close: () => ref.current(), priority };
    let at = stack.length - 1;
    while (at >= 0 && stack[at].priority > priority) at--;
    stack.splice(at + 1, 0, layer);
    arm();
    syncTg();
    return () => {
      const i = stack.indexOf(layer);
      if (i >= 0) {
        stack.splice(i, 1);
        if (!stack.length) scheduleDisarm();
        syncTg();
      }
    };
  }, [open]);
}
