import { useEffect } from 'react';

let locks = 0;
let savedY = 0;

export function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const b = document.body;
    if (locks++ === 0) {
      savedY = window.scrollY;
      Object.assign(b.style, { position: 'fixed', top: `-${savedY}px`, left: '0', right: '0', width: '100%', overflow: 'hidden' });
    }
    return () => {
      if (--locks === 0) {
        Object.assign(b.style, { position: '', top: '', left: '', right: '', width: '', overflow: '' });
        window.scrollTo(0, savedY);
      }
    };
  }, [active]);
}
