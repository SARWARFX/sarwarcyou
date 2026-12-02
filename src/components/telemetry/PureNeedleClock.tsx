import React, { useMemo } from 'react';

export interface PureNeedleClockProps {
  phases: number[]; // 8 diurnal phase totals: [00-04, 04-06, 06-09, 09-12, 12-15, 15-18, 18-20, 20-24]
  mode: 'day' | 'night';
  size?: number;
  className?: string;
}

const DAY_HOURS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
const NIGHT_HOURS = [18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5];

function getPhaseIndexForHour(hour24: number): { phaseIdx: number; spanHours: number } {
  if (hour24 < 4) return { phaseIdx: 0, spanHours: 4 }; // 00-04
  if (hour24 < 6) return { phaseIdx: 1, spanHours: 2 }; // 04-06
  if (hour24 < 9) return { phaseIdx: 2, spanHours: 3 }; // 06-09
  if (hour24 < 12) return { phaseIdx: 3, spanHours: 3 }; // 09-12
  if (hour24 < 15) return { phaseIdx: 4, spanHours: 3 }; // 12-15
  if (hour24 < 18) return { phaseIdx: 5, spanHours: 3 }; // 15-18
  if (hour24 < 20) return { phaseIdx: 6, spanHours: 2 }; // 18-20
  return { phaseIdx: 7, spanHours: 4 }; // 20-24
}

function formatHourLabel(hour24: number): string {
  const h = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const ampm = hour24 < 12 ? 'AM' : 'PM';
  return `${h}:00 ${ampm}`;
}

/**
 * Pure Sharp Tapered Needles Clock Graph (Option 9 variant):
 * - Zero outer circle, zero white ring, zero center dot
 * - Day (6 AM – 6 PM) in Sky Blue (#38bdf8), Night (6 PM – 6 AM) in Rose Red (#ef4444)
 */
export const PureNeedleClock: React.FC<PureNeedleClockProps> = ({
  phases,
  mode,
  size = 148,
  className = '',
}) => {
  const isDay = mode === 'day';
  const color = isDay ? '#38bdf8' : '#ef4444';
  const hours = isDay ? DAY_HOURS : NIGHT_HOURS;

  const { needles, maxVal } = useMemo(() => {
    const hourlyRates = Array.from({ length: 24 }, (_, h) => {
      const { phaseIdx, spanHours } = getPhaseIndexForHour(h);
      const total = phases[phaseIdx] || 0;
      return total / spanHours;
    });
    const max = Math.max(...hourlyRates, 1);

    const cx = 88;
    const cy = 88;
    const w = 3.2;

    const computed = hours.map((h24) => {
      const val = hourlyRates[h24] || 0;
      const ratio = val / max;
      const angle = ((h24 % 12) * 30 - 90) * (Math.PI / 180);
      const len = 14 + ratio * 66;
      const tipX = cx + Math.cos(angle) * len;
      const tipY = cy + Math.sin(angle) * len;
      const perp = angle + Math.PI / 2;

      const points = `${(cx + Math.cos(perp) * w).toFixed(2)},${(cy + Math.sin(perp) * w).toFixed(2)} ${tipX.toFixed(2)},${tipY.toFixed(2)} ${(cx - Math.cos(perp) * w).toFixed(2)},${(cy - Math.sin(perp) * w).toFixed(2)}`;
      return {
        h24,
        val: Math.round(val),
        ratio,
        points,
      };
    });

    return { needles: computed, maxVal: max };
  }, [phases, hours]);

  void maxVal;

  return (
    <div
      className={`flex flex-col items-center justify-center shrink-0 select-none ${className}`}
      style={{ fontFamily: "'Science Gothic', sans-serif" }}
    >
      <svg
        viewBox="0 0 176 176"
        width={size}
        height={size}
        className="overflow-visible"
        aria-label={isDay ? 'Daytime usage clock (6 AM to 6 PM)' : 'Nighttime usage clock (6 PM to 6 AM)'}
      >
        {needles.map((n) => (
          <polygon
            key={n.h24}
            points={n.points}
            fill={n.val > 0 ? color : 'rgba(255,255,255,0.14)'}
            opacity={n.val > 0 ? 0.38 + n.ratio * 0.62 : 0.35}
            className="transition-opacity duration-150 hover:opacity-100 cursor-pointer"
          >
            <title>{`${formatHourLabel(n.h24)}: ${n.val}m/hr`}</title>
          </polygon>
        ))}
      </svg>
      <span
        className="text-[10px] sm:text-[11px] font-bold tracking-[0.16em] uppercase mt-1"
        style={{
          color,
          textShadow: isDay
            ? '0 0 8px rgba(56, 189, 248, 0.45)'
            : '0 0 8px rgba(239, 68, 68, 0.45)',
        }}
      >
        {isDay ? 'DAY (6A – 6P)' : 'NIGHT (6P – 6A)'}
      </span>
    </div>
  );
};

export default PureNeedleClock;
