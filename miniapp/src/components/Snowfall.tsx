import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { useReducedMotion } from 'framer-motion';

type Flake = {
  id: number;
  left: string;
  size: string;
  duration: string;
  delay: string;
  drift: string;
  opacity: number;
};

/** Lightweight, decorative snowfall. It never captures taps or affects layout. */
export function Snowfall() {
  const reduceMotion = useReducedMotion();
  const flakes = useMemo<Flake[]>(() => Array.from({ length: 34 }, (_, id) => ({
    id,
    left: `${(id * 37 + 11) % 100}%`,
    size: `${3 + ((id * 13) % 5)}px`,
    duration: `${9 + ((id * 7) % 12)}s`,
    delay: `${-((id * 5) % 20)}s`,
    drift: `${((id * 17) % 70) - 35}px`,
    opacity: 0.28 + ((id * 11) % 55) / 100,
  })), []);

  if (reduceMotion) return null;

  return (
    <div className="snowfall" aria-hidden="true">
      {flakes.map((flake) => (
        <span
          className="snowfall__flake"
          key={flake.id}
          style={{
            left: flake.left,
            width: flake.size,
            height: flake.size,
            opacity: flake.opacity,
            animationDuration: flake.duration,
            animationDelay: flake.delay,
            ['--snow-drift' as string]: flake.drift,
          } as CSSProperties}
        />
      ))}
    </div>
  );
}
