import React, { useState } from 'react';

export interface InitializingArchiveLoaderProps {
  progress?: number;
  scheme?: 'blue' | 'red'; // 'blue' for tab switching, 'red' for page switching
  className?: string;
}

/**
 * Dead-center viewport loading indicator with 5 randomized static-position animations:
 * - Tab switching (`scheme="blue"`): Electric Blue & Sky Cyan
 * - Page switching (`scheme="red"`): Crimson & Rose Red
 * - Always locked at the exact middle point of the screen (`fixed inset-0 flex items-center justify-center`)
 */
export const InitializingArchiveLoader: React.FC<InitializingArchiveLoaderProps> = ({
  scheme = 'blue',
  className = '',
}) => {
  const [variant] = useState<number>(() => Math.floor(Math.random() * 5));
  const isRed = scheme === 'red';

  const primary = isRed ? '#ef4444' : '#38bdf8';
  const secondary = isRed ? '#f43f5e' : '#3b82f6';
  const glow = isRed ? 'rgba(239, 68, 68, 0.55)' : 'rgba(56, 189, 248, 0.55)';
  const coreBg = isRed ? '#ffe4e6' : '#e0f2fe';

  return (
    <div
      className={`fixed inset-0 z-[120] flex items-center justify-center pointer-events-none select-none ${className}`}
    >
      {/* Variant 0 (Option 1): Dual Orbital Ring (No Text) */}
      {variant === 0 && (
        <div className="relative w-20 h-20 sm:w-24 sm:h-24 flex items-center justify-center">
          <div
            className="absolute inset-0 rounded-full border-[2.5px] border-transparent"
            style={{
              borderTopColor: primary,
              borderRightColor: isRed ? 'rgba(239,68,68,0.25)' : 'rgba(56,189,248,0.25)',
              filter: `drop-shadow(0 0 10px ${glow})`,
              animation: 'svLoaderSpin 1.2s linear infinite',
            }}
          />
          <div
            className="absolute inset-[14px] sm:inset-[16px] rounded-full border-[2.5px] border-transparent"
            style={{
              borderBottomColor: secondary,
              borderLeftColor: isRed ? 'rgba(244,63,94,0.3)' : 'rgba(59,130,246,0.3)',
              animation: 'svLoaderSpinRev 0.85s linear infinite',
            }}
          />
          <div
            className="w-3 h-3 rounded-full"
            style={{
              backgroundColor: coreBg,
              boxShadow: `0 0 14px ${primary}`,
              animation: 'svLoaderPulseCore 1.2s ease-in-out infinite',
            }}
          />
        </div>
      )}

      {/* Variant 1 (Option 2): 5-Bar Laser Equalizer (No Text) */}
      {variant === 1 && (
        <div className="flex items-center gap-[7px] sm:gap-[8px] h-[48px]">
          {[0, 0.12, 0.24, 0.36, 0.48].map((delay, idx) => (
            <span
              key={idx}
              className="w-[4px] sm:w-[5px] h-[14px] rounded-full"
              style={{
                background: isRed
                  ? 'linear-gradient(180deg, #fda4af, #dc2626)'
                  : 'linear-gradient(180deg, #7dd3fc, #2563eb)',
                boxShadow: `0 0 12px ${glow}`,
                animation: `svLoaderEq 1s ease-in-out ${delay}s infinite`,
              }}
            />
          ))}
        </div>
      )}

      {/* Variant 2 (Option 3): Diamond Aperture Pulse (No Text) */}
      {variant === 2 && (
        <div className="relative w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center">
          <div
            className="absolute inset-0 rounded-xl"
            style={{
              border: `1.5px solid ${primary}`,
              animation: 'svLoaderPingDiamond 1.5s cubic-bezier(0, 0, 0.2, 1) infinite',
            }}
          />
          <div
            className="absolute inset-1.5 rounded-xl"
            style={{
              border: `2.5px solid ${primary}`,
              boxShadow: `0 0 18px ${glow}, inset 0 0 12px ${
                isRed ? 'rgba(239,68,68,0.2)' : 'rgba(56,189,248,0.2)'
              }`,
              animation: 'svLoaderBreatheDiamond 1.5s ease-in-out infinite',
            }}
          />
        </div>
      )}

      {/* Variant 3 (Option 4): Shimmer Wordmark + Hairline Sweep */}
      {variant === 3 && (
        <div className="flex flex-col items-center gap-3.5 px-4">
          <div
            className="text-lg sm:text-2xl md:text-3xl font-bold tracking-[0.14em] lowercase whitespace-nowrap"
            style={{
              fontFamily: "'Science Gothic', 'Inter', sans-serif",
              backgroundImage: isRed
                ? 'linear-gradient(90deg, #64748b 0%, #ef4444 35%, #ffffff 50%, #f43f5e 65%, #64748b 100%)'
                : 'linear-gradient(90deg, #64748b 0%, #38bdf8 35%, #ffffff 50%, #3b82f6 65%, #64748b 100%)',
              backgroundSize: '220% auto',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter: `drop-shadow(0 0 14px ${
                isRed ? 'rgba(239,68,68,0.5)' : 'rgba(56,189,248,0.5)'
              })`,
              animation: 'svLoaderShimmer 2s linear infinite',
            }}
          >
            streaming-site.pages.dev
          </div>
          <div className="w-[160px] sm:w-[220px] h-[2.5px] rounded-full overflow-hidden bg-white/10 relative">
            <div
              className="absolute inset-y-0 left-0 w-[45%] rounded-full"
              style={{
                background: isRed
                  ? 'linear-gradient(90deg, transparent, #ef4444, #ffffff)'
                  : 'linear-gradient(90deg, transparent, #38bdf8, #ffffff)',
                boxShadow: `0 0 12px ${primary}`,
                animation: 'svLoaderSlideBar 1.1s ease-in-out infinite',
              }}
            />
          </div>
        </div>
      )}

      {/* Variant 4 (Option 5): Minimal Pulse Dot + Split Address */}
      {variant === 4 && (
        <div className="flex items-center gap-3.5 text-base sm:text-xl md:text-2xl font-semibold tracking-[0.08em] whitespace-nowrap px-4">
          <span
            className="w-3 h-3 rounded-full shrink-0"
            style={{
              backgroundColor: primary,
              boxShadow: `0 0 14px ${primary}`,
              animation: 'svLoaderPulseCore 1s ease-in-out infinite',
            }}
          />
          <span>
            <span className="text-white">streaming-site</span>
            <span
              style={{
                color: primary,
                textShadow: `0 0 14px ${glow}`,
              }}
            >
              .pages.dev
            </span>
          </span>
        </div>
      )}
    </div>
  );
};

export default InitializingArchiveLoader;
