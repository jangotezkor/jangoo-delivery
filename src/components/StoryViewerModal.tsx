import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useBackLayer } from '../hooks/useBackStack';
import { X, ChevronLeft, ChevronRight, ShoppingBag, Eye, Trash2, Tag } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTelegram } from '../hooks/useTelegram';
import { isPromoUsable, useStoryPlaylist } from '../utils/promoStories';
import { formatSum } from '../utils/format';

const SLIDE_MS = 5000;
const HOLD_MS = 200;

const stop = (e: React.SyntheticEvent) => e.stopPropagation();

export const StoryViewerModal: React.FC = () => {
  const {
    activeStory,
    setActiveStory,
    lang,
    setActiveProductModal,
    products,
    isAdminLoggedIn,
    deleteStory,
    promoCodes,
    applyPromoCode,
    setActiveTab,
  } = useApp();
  const playlist = useStoryPlaylist();
  const { hapticImpact } = useTelegram();
  const ru = lang === 'ru';
  const [slideIdx, setSlideIdx] = useState(0);
  const [holding, setHolding] = useState(false);
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  const [notice, setNotice] = useState<string | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const holdFiredRef = useRef(false);
  const elapsedRef = useRef(0);
  const startedRef = useRef(0);
  const reducedMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const paused = holding || hidden;

  const storyId = activeStory?.id;
  const slides = activeStory?.slides ?? [];

  // New story: start from its first slide (state reset during render, no extra effect pass)
  const [shownStoryId, setShownStoryId] = useState(storyId);
  if (shownStoryId !== storyId) {
    setShownStoryId(storyId);
    setSlideIdx(0);
    setHolding(false);
    setNotice(null);
  }

  // A story without slides cannot be shown
  useEffect(() => {
    if (activeStory && slides.length === 0) setActiveStory(null);
  }, [activeStory, slides.length, setActiveStory]);

  useEffect(() => {
    const onVis = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const handleNext = useCallback(() => {
    if (!activeStory) return;
    hapticImpact('light');
    setNotice(null);
    if (slideIdx < slides.length - 1) {
      setSlideIdx(i => i + 1);
      return;
    }
    const at = playlist.findIndex(s => s.id === activeStory.id);
    if (at >= 0 && at < playlist.length - 1) setActiveStory(playlist[at + 1]);
    else setActiveStory(null);
  }, [activeStory, slideIdx, slides.length, playlist, setActiveStory, hapticImpact]);

  const handlePrev = useCallback(() => {
    if (!activeStory) return;
    hapticImpact('light');
    setNotice(null);
    if (slideIdx > 0) {
      setSlideIdx(i => i - 1);
      return;
    }
    const at = playlist.findIndex(s => s.id === activeStory.id);
    if (at > 0) setActiveStory(playlist[at - 1]);
  }, [activeStory, slideIdx, playlist, setActiveStory, hapticImpact]);

  const nextRef = useRef(handleNext);
  useEffect(() => {
    nextRef.current = handleNext;
  });

  // Slide change: the clock starts again (declared before the timer effect on purpose)
  useEffect(() => {
    elapsedRef.current = 0;
  }, [storyId, slideIdx]);

  // One timeout per slide; pausing keeps the time already spent. No auto-advance with reduced motion.
  useEffect(() => {
    if (!storyId || paused || reducedMotion) return;
    startedRef.current = performance.now();
    const t = setTimeout(() => nextRef.current(), Math.max(0, SLIDE_MS - elapsedRef.current));
    return () => {
      clearTimeout(t);
      elapsedRef.current += performance.now() - startedRef.current;
    };
  }, [storyId, slideIdx, paused, reducedMotion]);

  // System back / Escape / Telegram BackButton close this modal
  useBackLayer(!!activeStory, () => setActiveStory(null));

  useEffect(() => () => clearTimeout(holdTimerRef.current), []);

  if (!activeStory) return null;
  const currentSlide = slides[slideIdx] || slides[0];
  if (!currentSlide) return null;

  const isPromo = activeStory.id.startsWith('promo-');
  const pick = (uz?: string, rus?: string) => (ru ? rus || uz || '' : uz || '');

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Keep the release even when a mouse button is let go outside the story
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    holdFiredRef.current = false;
    clearTimeout(holdTimerRef.current);
    holdTimerRef.current = setTimeout(() => {
      holdFiredRef.current = true;
      setHolding(true);
    }, HOLD_MS);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    clearTimeout(holdTimerRef.current);
    setHolding(false);
    // A long press only pauses: it never switches the slide
    if (holdFiredRef.current) {
      holdFiredRef.current = false;
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.clientX - rect.left < rect.width * 0.35) handlePrev();
    else handleNext();
  };

  const handlePointerCancel = () => {
    clearTimeout(holdTimerRef.current);
    holdFiredRef.current = false;
    setHolding(false);
  };

  const handleAction = () => {
    hapticImpact('medium');
    if (currentSlide.promoCode) {
      const code = currentSlide.promoCode;
      const promo = promoCodes.find(p => p.code === code);
      if (!promo || !isPromoUsable(promo)) {
        setNotice(ru ? 'Промокод недоступен' : 'Promokod tugagan');
        return;
      }
      const result = applyPromoCode(code);
      if (result.ok) {
        setActiveStory(null);
        setActiveTab('cart');
      } else if (result.reason === 'minimum') {
        try { navigator.clipboard?.writeText(code).catch(() => {}); } catch { /* ignore */ }
        const min = formatSum(result.minOrderAmount);
        setNotice(ru ? `Код скопирован. Действует от ${min} сум` : `Kod nusxalandi. ${min} so'mdan qo'llanadi`);
      } else {
        setNotice(ru ? 'Промокод недоступен' : 'Promokod tugagan');
      }
      return;
    }
    if (currentSlide.productId) {
      const prod = products.find(p => p.id === currentSlide.productId);
      if (prod) {
        setActiveStory(null);
        setActiveProductModal(prod);
        return;
      }
    }
    // No product to open: back to the menu
    setActiveStory(null);
    setActiveTab('menu');
  };

  const actionText = pick(currentSlide.actionTextUz, currentSlide.actionTextRu);

  return (
    <div role="dialog" aria-modal="true" aria-label={pick(activeStory.titleUz, activeStory.titleRu)} className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center select-none backdrop-blur-md">
      <div
        className="relative w-full max-w-md h-full max-h-[860px] bg-gray-950 flex flex-col justify-between overflow-hidden sm:rounded-3xl shadow-2xl cursor-pointer touch-manipulation"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        {/* Progress bars */}
        <div className={`absolute left-0 right-0 z-20 px-3 flex gap-1.5 transition-opacity duration-200 top-[calc(0.75rem+env(safe-area-inset-top))] ${holding ? 'opacity-20' : 'opacity-100'}`}>
          {slides.map((slide, idx) => (
            <div key={slide.id} className="h-1 flex-1 bg-white/30 rounded-full overflow-hidden">
              <div
                key={idx === slideIdx ? `${activeStory.id}-${slideIdx}` : undefined}
                className="h-full w-full bg-white origin-left"
                style={
                  idx < slideIdx || (idx === slideIdx && reducedMotion)
                    ? { transform: 'scaleX(1)' }
                    : idx === slideIdx
                      ? { animation: `story-progress ${SLIDE_MS}ms linear forwards`, animationPlayState: paused ? 'paused' : 'running' }
                      : { transform: 'scaleX(0)' }
                }
              />
            </div>
          ))}
        </div>

        {/* Title and close */}
        <div className={`absolute left-0 right-0 z-20 px-4 flex items-center justify-between gap-2 text-white transition-opacity duration-200 top-[calc(1.5rem+env(safe-area-inset-top))] ${holding ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
          <span className="min-w-0 truncate font-bold text-sm tracking-wide bg-black/40 px-3 py-1.5 rounded-full backdrop-blur-md">
            {pick(activeStory.titleUz, activeStory.titleRu)}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {isAdminLoggedIn && !isPromo && (
              <button
                type="button"
                onPointerDown={stop}
                onPointerUp={stop}
                onClick={e => {
                  e.stopPropagation();
                  if (confirm(`Haqiqatan ham "${activeStory.titleUz}" storysini o'chirmoqchimisiz?`)) {
                    deleteStory(activeStory.id);
                    setActiveStory(null);
                  }
                }}
                className="min-h-11 px-3 rounded-full bg-red-700 hover:bg-red-800 text-white font-bold text-xs flex items-center gap-1"
                title="Storyni o'chirish"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>O'chirish</span>
              </button>
            )}
            <button
              type="button"
              onPointerDown={stop}
              onPointerUp={stop}
              onClick={e => {
                e.stopPropagation();
                hapticImpact('light');
                setActiveStory(null);
              }}
              aria-label={ru ? 'Закрыть' : 'Yopish'}
              className="min-h-11 min-w-11 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center hover:bg-black/60 active:scale-95 motion-reduce:active:scale-100 transition-all"
            >
              <X className="w-5 h-5 text-white" />
            </button>
          </div>
        </div>

        {/* Slide */}
        <div className="relative flex-1 w-full h-full">
          {currentSlide.image ? (
            <img src={currentSlide.image} alt="" className="w-full h-full object-cover" draggable={false} />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-brand-800 to-brand-950 flex items-center justify-center">
              <Tag className="w-24 h-24 text-white/10" aria-hidden="true" />
            </div>
          )}
          <div className={`absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/40 transition-opacity duration-200 ${holding ? 'opacity-30' : 'opacity-100'}`} />

          {holding && (
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none">
              <div className="p-3 bg-black/40 backdrop-blur-md rounded-full text-white/80">
                <Eye className="w-6 h-6" />
              </div>
            </div>
          )}

          <div className={`absolute bottom-6 left-0 right-0 z-20 px-5 pb-[env(safe-area-inset-bottom)] text-white transition-opacity duration-200 ${holding ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
            <h3 className="text-2xl font-black leading-tight drop-shadow-md break-words">{pick(currentSlide.titleUz, currentSlide.titleRu)}</h3>
            <p className="text-sm text-gray-100 mt-2 leading-relaxed drop-shadow-sm font-medium break-words">{pick(currentSlide.subtitleUz, currentSlide.subtitleRu)}</p>

            {notice && (
              <p role="status" className="mt-3 px-3 py-2 rounded-xl bg-black/60 text-white text-sm font-semibold">
                {notice}
              </p>
            )}

            {actionText && (
              <button
                type="button"
                onPointerDown={stop}
                onPointerUp={stop}
                onClick={e => {
                  e.stopPropagation();
                  handleAction();
                }}
                className="mt-4 w-full min-h-12 py-3 px-4 bg-brand-700 hover:bg-brand-800 active:scale-98 motion-reduce:active:scale-100 transition-all text-white font-extrabold text-sm rounded-2xl shadow-xl flex items-center justify-center gap-2"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{actionText}</span>
              </button>
            )}
          </div>
        </div>

        {/* Desktop side arrows */}
        <div className="hidden sm:flex absolute inset-y-0 left-2 items-center z-20 pointer-events-none">
          {(slideIdx > 0 || playlist.findIndex(s => s.id === activeStory.id) > 0) && (
            <button
              type="button"
              onPointerDown={stop}
              onPointerUp={stop}
              onClick={e => {
                e.stopPropagation();
                handlePrev();
              }}
              aria-label={ru ? 'Назад' : 'Oldingi'}
              className="pointer-events-auto min-h-11 min-w-11 flex items-center justify-center rounded-full bg-white/20 hover:bg-white/40 text-white backdrop-blur-xs transition-colors"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
          )}
        </div>
        <div className="hidden sm:flex absolute inset-y-0 right-2 items-center z-20 pointer-events-none">
          <button
            type="button"
            onPointerDown={stop}
            onPointerUp={stop}
            onClick={e => {
              e.stopPropagation();
              handleNext();
            }}
            aria-label={ru ? 'Далее' : 'Keyingi'}
            className="pointer-events-auto min-h-11 min-w-11 flex items-center justify-center rounded-full bg-white/20 hover:bg-white/40 text-white backdrop-blur-xs transition-colors"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
};
