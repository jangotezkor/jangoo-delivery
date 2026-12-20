import { useEffect, useState } from 'react';

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready: () => void;
        expand: () => void;
        close: () => void;
        initData?: string;
        disableVerticalSwipes?: () => void;
        isVersionAtLeast?: (v: string) => boolean;
        MainButton: {
          text: string;
          color: string;
          textColor: string;
          isVisible: boolean;
          isActive: boolean;
          isProgressVisible: boolean;
          setText: (text: string) => void;
          onClick: (fn: () => void) => void;
          offClick: (fn: () => void) => void;
          show: () => void;
          hide: () => void;
          enable: () => void;
          disable: () => void;
          showProgress: (leaveActive?: boolean) => void;
          hideProgress: () => void;
        };
        BackButton: {
          isVisible: boolean;
          onClick: (fn: () => void) => void;
          offClick: (fn: () => void) => void;
          show: () => void;
          hide: () => void;
        };
        HapticFeedback: {
          impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
          notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
          selectionChanged: () => void;
        };
        initDataUnsafe?: {
          user?: {
            id: number;
            first_name: string;
            last_name?: string;
            username?: string;
            language_code?: string;
          };
          query_id?: string;
        };
        sendData: (data: string) => void;
        openTelegramLink: (url: string) => void;
        openLink: (url: string) => void;
        setHeaderColor: (color: string) => void;
        setBackgroundColor: (color: string) => void;
        colorScheme?: 'light' | 'dark';
        onEvent?: (event: string, fn: () => void) => void;
        offEvent?: (event: string, fn: () => void) => void;
        themeParams?: Record<string, string>;
      };
    };
  }
}

/** App palette shared with Telegram chrome (see src/index.css). */
export const APP_COLORS = {
  primary: '#7AC943',
  primaryStrong: '#5FA82E',
  lightBg: '#F9FAFB',
  lightSurface: '#ffffff',
  darkBg: '#18191A',
  darkSurface: '#242526',
};

/** Telegram clients older than the given Bot API version log warnings for newer methods. */
function supports(tg: any, version: string): boolean {
  try {
    return typeof tg?.isVersionAtLeast === 'function' ? Boolean(tg.isVersionAtLeast(version)) : false;
  } catch {
    return false;
  }
}

export function useTelegram() {
  const [tg] = useState(() => (typeof window !== 'undefined' ? window.Telegram?.WebApp : undefined));
  const isInsideTelegram = Boolean(tg?.initDataUnsafe?.user || tg?.ready);

  useEffect(() => {
    if (tg) {
      try {
        tg.ready();
        tg.expand();
        // Enable closing confirmation to avoid accidental close when placing order
        if (supports(tg, '6.2')) (tg as any).enableClosingConfirmation?.();
        if (supports(tg, '7.7')) tg.disableVerticalSwipes?.();

        // Apply native Telegram Theme CSS variables if provided
        const params = tg.themeParams;
        if (params) {
          const root = document.documentElement;
          if (params.bg_color) root.style.setProperty('--tg-theme-bg-color', params.bg_color);
          if (params.text_color) root.style.setProperty('--tg-theme-text-color', params.text_color);
          if (params.hint_color) root.style.setProperty('--tg-theme-hint-color', params.hint_color);
          if (params.button_color) root.style.setProperty('--tg-theme-button-color', params.button_color);
          if (params.button_text_color) root.style.setProperty('--tg-theme-button-text-color', params.button_text_color);
          if (params.secondary_bg_color) root.style.setProperty('--tg-theme-secondary-bg-color', params.secondary_bg_color);
        }

      } catch (e) {
        // ignore if not supported in browser preview
      }
    }
  }, [tg]);

  // Keep Telegram's header/background in step with the app's real colours (light #ffffff/#F9FAFB, dark #242526/#18191A).
  useEffect(() => {
    if (!tg) return;
    const syncColors = () => {
      try {
        const isDark = document.documentElement.classList.contains('dark');
        if (!supports(tg, '6.1')) return;
        tg.setHeaderColor?.(isDark ? APP_COLORS.darkSurface : APP_COLORS.lightSurface);
        tg.setBackgroundColor?.(isDark ? APP_COLORS.darkBg : APP_COLORS.lightBg);
      } catch (e) {}
    };
    syncColors();
    const observer = new MutationObserver(syncColors);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    tg.onEvent?.('themeChanged', syncColors);
    return () => {
      observer.disconnect();
      tg.offEvent?.('themeChanged', syncColors);
    };
  }, [tg]);

  const hapticImpact = (style: 'light' | 'medium' | 'heavy' = 'light') => {
    try {
      if (supports(tg, '6.1')) tg?.HapticFeedback?.impactOccurred(style);
    } catch (e) {}
  };

  const hapticNotification = (type: 'error' | 'success' | 'warning') => {
    try {
      if (supports(tg, '6.1')) tg?.HapticFeedback?.notificationOccurred(type);
    } catch (e) {}
  };

  const hapticSelection = () => {
    try {
      if (supports(tg, '6.1')) tg?.HapticFeedback?.selectionChanged();
    } catch (e) {}
  };

  return {
    tg,
    isInsideTelegram,
    user: tg?.initDataUnsafe?.user,
    hapticImpact,
    hapticNotification,
    hapticSelection,
    close: () => tg?.close(),
  };
}
