import React, { useState, useRef } from 'react';
import { ChevronRight, Check } from 'lucide-react';
import { useTelegram } from '../../hooks/useTelegram';

interface SwipeButtonProps {
  label: string;
  confirmedLabel?: string;
  onConfirm: () => void;
  color?: 'emerald' | 'blue' | 'amber';
  disabled?: boolean;
}

export const SwipeButton: React.FC<SwipeButtonProps> = ({
  label,
  confirmedLabel = "Bajarildi ✓",
  onConfirm,
  color = 'emerald',
  disabled = false
}) => {
  const { hapticImpact, hapticNotification } = useTelegram();
  const [dragProgress, setDragProgress] = useState(0); // 0 to 1
  const [isDragging, setIsDragging] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const startXRef = useRef(0);

  const colorStyles = {
    emerald: {
      trackBg: 'bg-emerald-950/30 dark:bg-emerald-950/60 border-emerald-500/40',
      activeTrack: 'bg-emerald-600',
      thumbBg: 'bg-gradient-to-r from-emerald-500 to-green-600 text-white shadow-emerald-600/50',
      text: 'text-emerald-800 dark:text-emerald-300'
    },
    blue: {
      trackBg: 'bg-blue-950/30 dark:bg-blue-950/60 border-blue-500/40',
      activeTrack: 'bg-blue-600',
      thumbBg: 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-blue-600/50',
      text: 'text-blue-800 dark:text-blue-300'
    },
    amber: {
      trackBg: 'bg-amber-950/30 dark:bg-amber-950/60 border-amber-500/40',
      activeTrack: 'bg-amber-600',
      thumbBg: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-orange-600/50',
      text: 'text-amber-800 dark:text-amber-300'
    }
  }[color];

  const handleStart = (clientX: number) => {
    if (disabled || isConfirmed) return;
    setIsDragging(true);
    startXRef.current = clientX;
    try { hapticImpact('light'); } catch {}
  };

  const handleMove = (clientX: number) => {
    if (!isDragging || disabled || isConfirmed || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const maxDrag = rect.width - 56; // thumb width is 50px + padding
    const delta = clientX - startXRef.current;
    const clamped = Math.max(0, Math.min(delta, maxDrag));
    const progress = clamped / maxDrag;
    setDragProgress(progress);

    if (progress >= 0.88) {
      handleComplete();
    }
  };

  const handleEnd = () => {
    if (!isDragging || isConfirmed) return;
    setIsDragging(false);
    if (dragProgress < 0.88) {
      setDragProgress(0);
    }
  };

  const handleComplete = () => {
    setIsDragging(false);
    setDragProgress(1);
    setIsConfirmed(true);
    try {
      hapticNotification('success');
      hapticImpact('heavy');
    } catch {}
    onConfirm();
    
    // Reset after 1.8s
    setTimeout(() => {
      setIsConfirmed(false);
      setDragProgress(0);
    }, 1800);
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={(e) => isDragging && handleMove(e.clientX)}
      onMouseUp={handleEnd}
      onMouseLeave={handleEnd}
      onTouchMove={(e) => isDragging && handleMove(e.touches[0].clientX)}
      onTouchEnd={handleEnd}
      className={`relative h-14 w-full rounded-2xl border select-none overflow-hidden transition-colors ${
        colorStyles.trackBg
      } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'}`}
    >
      {/* Active Fill Track */}
      <div
        className={`absolute top-0 bottom-0 left-0 transition-all duration-75 ${colorStyles.activeTrack} opacity-30`}
        style={{ width: `${dragProgress * 100}%` }}
      />

      {/* Center Animated Shimmer Label */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-12">
        <span className={`text-xs font-black uppercase tracking-wider transition-opacity ${colorStyles.text} ${
          dragProgress > 0.4 ? 'opacity-30' : 'opacity-100'
        }`}>
          {isConfirmed ? confirmedLabel : label}
        </span>
      </div>

      {/* Draggable Thumb Button (Min 48x48px as required by courier spec) */}
      <div
        onMouseDown={(e) => handleStart(e.clientX)}
        onTouchStart={(e) => handleStart(e.touches[0].clientX)}
        onClick={() => {
          // Fallback click support for desktop or accessibility
          if (dragProgress === 0) {
            handleComplete();
          }
        }}
        style={{
          transform: `translateX(${dragProgress * ((containerRef.current?.getBoundingClientRect().width || 300) - 56)}px)`,
          transition: isDragging ? 'none' : 'transform 0.25s ease-out'
        }}
        className={`absolute top-1 left-1 w-12 h-12 rounded-xl flex items-center justify-center font-black shadow-lg transition-colors ${
          colorStyles.thumbBg
        }`}
        title="Surib tasdiqlang"
      >
        {isConfirmed ? (
          <Check className="w-5 h-5 text-white animate-scale-up" />
        ) : (
          <div className="flex items-center space-x-[-2px]">
            <ChevronRight className="w-4 h-4 opacity-75" />
            <ChevronRight className="w-5 h-5 font-black" />
          </div>
        )}
      </div>
    </div>
  );
};
