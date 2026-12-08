import { useEffect, useState } from 'react';

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready: () => void;
        expand: () => void;
        close: () => void;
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
        themeParams?: Record<string, string>;
      };
    };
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
        (tg as any).enableClosingConfirmation?.();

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

        const isDark = tg.colorScheme === 'dark' || document.documentElement.classList.contains('dark');
        tg.setHeaderColor?.(isDark ? '#020617' : '#ffffff');
        tg.setBackgroundColor?.(isDark ? '#020617' : '#f8fafc');
      } catch (e) {
        // ignore if not supported in browser preview
      }
    }
  }, [tg]);

  const hapticImpact = (style: 'light' | 'medium' | 'heavy' = 'light') => {
    try {
      tg?.HapticFeedback?.impactOccurred(style);
    } catch (e) {}
  };

  const hapticNotification = (type: 'error' | 'success' | 'warning') => {
    try {
      tg?.HapticFeedback?.notificationOccurred(type);
    } catch (e) {}
  };

  const hapticSelection = () => {
    try {
      tg?.HapticFeedback?.selectionChanged();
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
    sendData: (data: string) => tg?.sendData(data),
  };
}
