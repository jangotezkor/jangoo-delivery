import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useBackLayer } from '../hooks/useBackStack';
import { X, ChevronLeft, ChevronRight, ShoppingBag, Eye, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTelegram } from '../hooks/useTelegram';

export const StoryViewerModal: React.FC = () => {
  const { 
    activeStory, 
    setActiveStory, 
    stories, 
    lang, 
    setActiveProductModal, 
    products,
    isAdminLoggedIn,
    deleteStory
  } = useApp();
  const { hapticImpact } = useTelegram();
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const pressStartTimeRef = useRef<number>(0);
  const isHoldingRef = useRef<boolean>(false);

  useEffect(() => {
    setCurrentSlideIndex(0);
    setProgress(0);
    setIsPaused(false);
  }, [activeStory]);

  const handleNext = useCallback(() => {
    if (!activeStory) return;
    hapticImpact('light');
    if (currentSlideIndex < activeStory.slides.length - 1) {
      setCurrentSlideIndex((c) => c + 1);
      setProgress(0);
    } else {
      // Find next story in playlist
      const currentStoryIdx = stories.findIndex((s) => s.id === activeStory.id);
      if (currentStoryIdx >= 0 && currentStoryIdx < stories.length - 1) {
        setActiveStory(stories[currentStoryIdx + 1]);
      } else {
        setActiveStory(null);
      }
    }
  }, [activeStory, currentSlideIndex, stories, setActiveStory, hapticImpact]);

  const handlePrev = useCallback(() => {
    if (!activeStory) return;
    hapticImpact('light');
    if (currentSlideIndex > 0) {
      setCurrentSlideIndex((c) => c - 1);
      setProgress(0);
    } else {
      // Go to previous story if available
      const currentStoryIdx = stories.findIndex((s) => s.id === activeStory.id);
      if (currentStoryIdx > 0) {
        const prevStory = stories[currentStoryIdx - 1];
        setActiveStory(prevStory);
      }
    }
  }, [activeStory, currentSlideIndex, stories, setActiveStory, hapticImpact]);

  // Auto-play timer (pauses when user holds down)
  useEffect(() => {
    if (!activeStory || isPaused) return;

    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          handleNext();
          return 0;
        }
        return prev + 1.25; // ~4 seconds per slide (80 * 50ms)
      });
    }, 50);

    return () => clearInterval(interval);
  }, [activeStory, isPaused, handleNext]);

  // System back / Escape / Telegram BackButton close this modal
  useBackLayer(!!activeStory, () => setActiveStory(null));

  if (!activeStory) return null;

  const currentSlide = activeStory.slides[currentSlideIndex] || activeStory.slides[0];

  const handlePointerDown = () => {
    pressStartTimeRef.current = Date.now();
    isHoldingRef.current = false;
    // Set pause after brief threshold (150ms) so user can tap without pausing flicker
    const timer = setTimeout(() => {
      if (pressStartTimeRef.current > 0) {
        isHoldingRef.current = true;
        setIsPaused(true);
      }
    }, 150);
    (window as any)._storyHoldTimer = timer;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((window as any)._storyHoldTimer) {
      clearTimeout((window as any)._storyHoldTimer);
    }
    const elapsed = Date.now() - pressStartTimeRef.current;
    pressStartTimeRef.current = 0;
    setIsPaused(false);

    // If held for more than 200ms, it was a long-press pause -> don't switch slide
    if (elapsed > 200 || isHoldingRef.current) {
      isHoldingRef.current = false;
      return;
    }

    // Otherwise it was a quick tap: check tap position
    const rect = e.currentTarget.getBoundingClientRect();
    const tapX = e.clientX - rect.left;
    const width = rect.width;

    if (tapX < width * 0.35) {
      handlePrev();
    } else {
      handleNext();
    }
  };

  const handleAction = (e: React.MouseEvent) => {
    e.stopPropagation();
    hapticImpact('medium');
    if (currentSlide.productId) {
      const prod = products.find((p) => p.id === currentSlide.productId);
      if (prod) {
        setActiveStory(null);
        setActiveProductModal(prod);
        return;
      }
    }
    setActiveStory(null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center select-none backdrop-blur-md">
      <div 
        className="relative w-full max-w-md h-full max-h-[860px] bg-gray-950 flex flex-col justify-between overflow-hidden sm:rounded-3xl shadow-2xl cursor-pointer"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          setIsPaused(false);
          pressStartTimeRef.current = 0;
        }}
      >
        {/* Top Progress Bars (Fades slightly when paused) */}
        <div className={`absolute top-3 left-0 right-0 z-20 px-3 flex space-x-1.5 transition-opacity duration-200 ${isPaused ? 'opacity-20' : 'opacity-100'}`}>
          {activeStory.slides.map((slide, idx) => (
            <div key={slide.id} className="h-1 flex-1 bg-white/30 rounded-full overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-75 ease-linear"
                style={{
                  width:
                    idx < currentSlideIndex
                      ? '100%'
                      : idx === currentSlideIndex
                      ? `${progress}%`
                      : '0%',
                }}
              />
            </div>
          ))}
        </div>

        {/* Top Header with title & close (Hides when long-pressing) */}
        <div className={`absolute top-6 left-0 right-0 z-20 px-4 flex items-center justify-between text-white transition-opacity duration-200 ${isPaused ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
          <div className="flex items-center space-x-2">
            <span className="font-bold text-sm tracking-wide bg-black/40 px-3 py-1 rounded-full backdrop-blur-md">
              {lang === 'uz' ? activeStory.titleUz : activeStory.titleRu}
            </span>
          </div>
          <div className="flex items-center space-x-2">
            {isAdminLoggedIn && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (confirm(`Haqiqatan ham "${activeStory.titleUz}" storysini o'chirmoqchimisiz?`)) {
                    deleteStory(activeStory.id);
                    setActiveStory(null);
                  }
                }}
                className="px-2.5 py-1 rounded-full bg-red-600/80 hover:bg-red-700 text-white font-bold text-xs backdrop-blur-md flex items-center space-x-1"
                title="Storyni o'chirish"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>O'chirish</span>
              </button>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                hapticImpact('light');
                setActiveStory(null);
              }}
              className="w-8 h-8 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center hover:bg-black/60 active:scale-95 transition-all"
            >
              <X className="w-5 h-5 text-white" />
            </button>
          </div>
        </div>

        {/* Background Image & Slide Content */}
        <div className="relative flex-1 w-full h-full">
          <img
            src={currentSlide.image}
            alt="Story Slide"
            className="w-full h-full object-cover"
            draggable={false}
          />
          <div className={`absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/40 transition-opacity duration-200 ${isPaused ? 'opacity-30' : 'opacity-100'}`} />

          {/* Pause Indicator overlay (optional subtle icon when holding) */}
          {isPaused && (
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none">
              <div className="p-3 bg-black/40 backdrop-blur-md rounded-full text-white/80">
                <Eye className="w-6 h-6" />
              </div>
            </div>
          )}

          {/* Slide Text & Action (Hides when paused so image is clearly visible) */}
          <div className={`absolute bottom-6 left-0 right-0 z-20 px-5 text-white transition-opacity duration-200 ${isPaused ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
            <h3 className="text-2xl font-black leading-tight drop-shadow-md">
              {lang === 'uz' ? currentSlide.titleUz : currentSlide.titleRu}
            </h3>
            <p className="text-sm text-gray-200 mt-2 leading-relaxed drop-shadow-sm font-medium">
              {lang === 'uz' ? currentSlide.subtitleUz : currentSlide.subtitleRu}
            </p>

            {currentSlide.actionTextUz && (
              <button
                onClick={handleAction}
                className="mt-5 w-full py-3.5 px-4 bg-brand-600 hover:bg-brand-700 active:scale-98 transition-all text-white font-extrabold text-sm rounded-2xl shadow-xl flex items-center justify-center space-x-2"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>
                  {lang === 'uz' ? currentSlide.actionTextUz : (currentSlide.actionTextRu || currentSlide.actionTextUz)}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Desktop Side Arrows */}
        <div className="hidden sm:flex absolute inset-y-0 left-2 items-center z-20 pointer-events-none">
          {currentSlideIndex > 0 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handlePrev();
              }}
              className="pointer-events-auto p-1.5 rounded-full bg-white/20 hover:bg-white/40 text-white backdrop-blur-xs transition-colors"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
          )}
        </div>
        <div className="hidden sm:flex absolute inset-y-0 right-2 items-center z-20 pointer-events-none">
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleNext();
            }}
            className="pointer-events-auto p-1.5 rounded-full bg-white/20 hover:bg-white/40 text-white backdrop-blur-xs transition-colors"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
};
