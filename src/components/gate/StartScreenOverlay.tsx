import React, { useEffect, useState } from 'react';

/**
 * Option 4 Start / Restart Screen Animation:
 * Focus-Snap `streaming-site.pages.dev` wordmark + blue-to-red gradient line,
 * locked at the exact middle point of a pure black screen on initial site load/refresh.
 */
export const StartScreenOverlay: React.FC = () => {
  const [visible, setVisible] = useState(true);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFadingOut(true), 1250);
    const removeTimer = setTimeout(() => setVisible(false), 1600);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(removeTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      className={`fixed inset-0 z-[220] bg-black flex items-center justify-center pointer-events-none select-none transition-opacity duration-350 ${
        fadingOut ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center gap-2.5 px-4">
        <div
          className="text-[15px] sm:text-base font-bold text-white lowercase whitespace-nowrap"
          style={{
            fontFamily: "'Science Gothic', 'Inter', sans-serif",
            textShadow: '0 0 16px rgba(56, 189, 248, 0.65)',
            animation: 'svStartFocusSnap 1.5s ease-in-out forwards',
          }}
        >
          streaming-site.pages.dev
        </div>
        <div
          className="w-[140px] h-[1.5px]"
          style={{
            background: 'linear-gradient(90deg, #38bdf8, #ef4444)',
            animation: 'svStartLineExpand 1.5s ease-in-out forwards',
          }}
        />
      </div>
    </div>
  );
};

export default StartScreenOverlay;
