import { useEffect, useMemo, useRef } from 'react';
import { motion } from 'framer-motion';

const cyan = '#67e8f9';
const blue = '#60a5fa';
const violet = '#a78bfa';

const seeded = (index, salt = 1) => {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

const circuitPaths = [
  'M49 40 H38 L35 37 H24 L20 33 H10',
  'M51 40 H62 L66 36 H75 L79 32 H91',
  'M48 46 H35 L31 42 H18',
  'M52 46 H65 L70 42 H84',
  'M47 54 H34 L29 58 H15',
  'M53 54 H66 L71 58 H86',
  'M49 61 H37 L33 66 H22 L18 70 H8',
  'M51 61 H63 L67 66 H78 L82 70 H92',
  'M42 38 V27 L38 23 H30',
  'M58 38 V27 L62 23 H70',
  'M42 62 V74 L37 79 H29',
  'M58 62 V74 L63 79 H71',
  'M45 34 V18',
  'M55 34 V18',
  'M45 66 V84',
  'M55 66 V84'
].map((d, index) => ({
  id: `processor-path-${index}`,
  d,
  duration: 5.8 + seeded(index, 3) * 5.8,
  delay: -seeded(index, 4) * 7,
  color: index % 3 === 0 ? cyan : index % 3 === 1 ? blue : violet
}));

const makeParticle = (index) => {
  const towardCenter = seeded(index, 10) > 0.64;
  const x = towardCenter ? 24 + seeded(index, 11) * 52 : seeded(index, 12) * 100;
  const y = towardCenter ? 25 + seeded(index, 13) * 50 : seeded(index, 14) * 100;

  return {
    id: index,
    x,
    y,
    size: 0.55 + seeded(index, 15) * 1.9,
    opacity: 0.08 + seeded(index, 16) * 0.36,
    driftX: Math.round((seeded(index, 17) - 0.5) * 90),
    driftY: Math.round((seeded(index, 18) - 0.5) * 110),
    duration: 24 + seeded(index, 19) * 44,
    delay: -seeded(index, 20) * 40,
    color: seeded(index, 21) > 0.72 ? violet : seeded(index, 22) > 0.45 ? cyan : '#dff7ff'
  };
};

const makePixel = (index) => {
  const side = index % 2 === 0 ? -1 : 1;
  const band = Math.floor(index / 2) % 6;

  return {
    id: index,
    x: 50 + side * (15 + seeded(index, 30) * 26),
    y: 32 + band * 6 + seeded(index, 31) * 4,
    size: seeded(index, 32) > 0.82 ? 3 : 2,
    driftX: side * (10 + seeded(index, 33) * 34),
    driftY: Math.round((seeded(index, 34) - 0.5) * 26),
    delay: -seeded(index, 35) * 14,
    duration: 8 + seeded(index, 36) * 12,
    opacity: 0.14 + seeded(index, 37) * 0.5
  };
};

const makeStar = (index) => ({
  id: index,
  x: seeded(index, 40) * 100,
  y: seeded(index, 41) * 100,
  size: seeded(index, 42) > 0.9 ? 2 : 1,
  opacity: 0.07 + seeded(index, 43) * 0.22,
  delay: -seeded(index, 44) * 10,
  duration: 9 + seeded(index, 45) * 14
});

const makeGridGlint = (index) => ({
  id: index,
  x: `${14 + seeded(index, 50) * 72}%`,
  y: `${12 + seeded(index, 51) * 76}%`,
  delay: `${-seeded(index, 52) * 18}s`,
  duration: `${8 + seeded(index, 53) * 10}s`
});

const makeAurora = (index) => ({
  id: index,
  left: `${8 + seeded(index, 60) * 58}%`,
  top: `${-24 + seeded(index, 61) * 76}%`,
  width: `${34 + seeded(index, 62) * 28}rem`,
  height: `${26 + seeded(index, 63) * 24}rem`,
  color: index % 3 === 0 ? 'rgba(34,211,238,0.14)' : index % 3 === 1 ? 'rgba(59,130,246,0.12)' : 'rgba(139,92,246,0.12)',
  delay: -seeded(index, 64) * 20,
  duration: 38 + seeded(index, 65) * 32
});

export default function AnimatedBackground() {
  const rootRef = useRef(null);

  const stars = useMemo(() => Array.from({ length: 72 }, (_, index) => makeStar(index)), []);
  const particles = useMemo(() => Array.from({ length: 180 }, (_, index) => makeParticle(index)), []);
  const pixels = useMemo(() => Array.from({ length: 150 }, (_, index) => makePixel(index)), []);
  const gridGlints = useMemo(() => Array.from({ length: 36 }, (_, index) => makeGridGlint(index)), []);
  const auroras = useMemo(() => Array.from({ length: 5 }, (_, index) => makeAurora(index)), []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const pointer = { x: 0.5, y: 0.5 };
    const smooth = { x: 0.5, y: 0.5 };
    let frame = 0;

    const updatePointer = (event) => {
      pointer.x = event.clientX / window.innerWidth;
      pointer.y = event.clientY / window.innerHeight;
    };

    const animate = () => {
      smooth.x += (pointer.x - smooth.x) * 0.06;
      smooth.y += (pointer.y - smooth.y) * 0.06;

      root.style.setProperty('--mouse-x', `${smooth.x * 100}%`);
      root.style.setProperty('--mouse-y', `${smooth.y * 100}%`);
      root.style.setProperty('--stars-x', `${(0.5 - smooth.x) * 4}px`);
      root.style.setProperty('--stars-y', `${(0.5 - smooth.y) * 3}px`);
      root.style.setProperty('--grid-x', `${(0.5 - smooth.x) * 7}px`);
      root.style.setProperty('--grid-y', `${(0.5 - smooth.y) * 5}px`);
      root.style.setProperty('--particles-x', `${(smooth.x - 0.5) * 11}px`);
      root.style.setProperty('--particles-y', `${(smooth.y - 0.5) * 8}px`);
      root.style.setProperty('--aurora-x', `${(0.5 - smooth.x) * 12}px`);
      root.style.setProperty('--aurora-y', `${(0.5 - smooth.y) * 8}px`);
      root.style.setProperty('--circuit-x', `${(smooth.x - 0.5) * 17}px`);
      root.style.setProperty('--circuit-y', `${(smooth.y - 0.5) * 11}px`);
      root.style.setProperty('--fog-x', `${(0.5 - smooth.x) * 8}px`);
      root.style.setProperty('--fog-y', `${(0.5 - smooth.y) * 5}px`);

      frame = window.requestAnimationFrame(animate);
    };

    window.addEventListener('pointermove', updatePointer, { passive: true });
    frame = window.requestAnimationFrame(animate);

    return () => {
      window.removeEventListener('pointermove', updatePointer);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={rootRef} className="ai-command-background processor-background pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="absolute inset-0 bg-[#02050d]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,rgba(8,145,178,0.2),transparent_22%),radial-gradient(circle_at_18%_18%,rgba(14,165,233,0.11),transparent_28%),radial-gradient(circle_at_82%_20%,rgba(99,102,241,0.12),transparent_28%),linear-gradient(135deg,#02040a_0%,#06101f_42%,#02040b_100%)]" />

      <div className="depth-layer processor-stars absolute inset-0">
        {stars.map((star) => (
          <span
            key={star.id}
            className="processor-star"
            style={{
              left: `${star.x}%`,
              top: `${star.y}%`,
              width: `${star.size}px`,
              height: `${star.size}px`,
              opacity: star.opacity,
              animationDelay: `${star.delay}s`,
              animationDuration: `${star.duration}s`
            }}
          />
        ))}
      </div>

      <div className="depth-layer processor-grid-layer absolute inset-0">
        <div className="processor-blueprint-grid absolute inset-[-10%]" />
        {gridGlints.map((glint) => (
          <span
            key={glint.id}
            className="processor-grid-glint"
            style={{ left: glint.x, top: glint.y, animationDelay: glint.delay, animationDuration: glint.duration }}
          />
        ))}
      </div>

      <div className="depth-layer processor-aurora-layer absolute inset-0 mix-blend-screen">
        {auroras.map((aurora) => (
          <motion.div
            key={aurora.id}
            className="processor-aurora absolute rounded-full"
            style={{
              left: aurora.left,
              top: aurora.top,
              width: aurora.width,
              height: aurora.height,
              background: `radial-gradient(circle at 46% 46%, ${aurora.color}, transparent 66%)`
            }}
            animate={{
              x: ['-5%', '6%', '-3%', '4%', '-5%'],
              y: ['2%', '-4%', '5%', '-2%', '2%'],
              rotate: ['-8deg', '8deg', '18deg', '-5deg', '-8deg'],
              scale: [1, 1.12, 0.96, 1.08, 1],
              opacity: [0.34, 0.62, 0.42, 0.54, 0.34]
            }}
            transition={{ duration: aurora.duration, repeat: Infinity, ease: 'easeInOut', delay: aurora.delay }}
          />
        ))}
      </div>

      <div className="processor-core absolute left-1/2 top-1/2 h-[34rem] w-[42rem] -translate-x-1/2 -translate-y-1/2" />
      <div className="processor-glass-reflection absolute left-1/2 top-1/2 h-[36rem] w-[46rem] -translate-x-1/2 -translate-y-1/2" />

      <div className="depth-layer processor-circuit-layer absolute inset-0">
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs>
            <filter id="processorGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="0.45" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {circuitPaths.map((path) => (
            <g key={path.id}>
              <path id={path.id} d={path.d} className="processor-circuit-path processor-circuit-path-base" />
              <path
                d={path.d}
                className="processor-circuit-path processor-circuit-path-live"
                style={{ '--circuit-delay': `${path.delay}s`, '--circuit-duration': `${path.duration + 4}s`, stroke: path.color }}
              />
              <circle r="0.42" fill={path.color} className="processor-energy-packet">
                <animateMotion dur={`${path.duration}s`} begin={`${path.delay}s`} repeatCount="indefinite" rotate="auto">
                  <mpath href={`#${path.id}`} />
                </animateMotion>
              </circle>
            </g>
          ))}

          {[
            [10, 33],
            [91, 32],
            [18, 42],
            [84, 42],
            [15, 58],
            [86, 58],
            [8, 70],
            [92, 70],
            [30, 23],
            [70, 23],
            [29, 79],
            [71, 79],
            [45, 18],
            [55, 18],
            [45, 84],
            [55, 84]
          ].map(([x, y], index) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={index % 4 === 0 ? 0.72 : 0.52} className="processor-terminal" />
          ))}
        </svg>
      </div>

      <div className="depth-layer processor-particle-layer absolute inset-0">
        {particles.map((particle) => (
          <span
            key={particle.id}
            className="processor-particle"
            style={{
              left: `${particle.x}%`,
              top: `${particle.y}%`,
              width: `${particle.size}px`,
              height: `${particle.size}px`,
              backgroundColor: particle.color,
              boxShadow: `0 0 ${8 + particle.size * 4}px ${particle.color}`,
              '--particle-min': particle.opacity * 0.38,
              '--particle-max': Math.min(0.72, particle.opacity * 1.4),
              '--drift-x': `${particle.driftX}px`,
              '--drift-y': `${particle.driftY}px`,
              '--drift-x-soft': `${particle.driftX * 0.62}px`,
              '--drift-y-soft': `${particle.driftY * -0.36}px`,
              animationDelay: `${particle.delay}s`,
              animationDuration: `${particle.duration}s`
            }}
          />
        ))}
      </div>

      <div className="depth-layer processor-pixel-layer absolute inset-0">
        {pixels.map((pixel) => (
          <span
            key={pixel.id}
            className="processor-pixel"
            style={{
              left: `${pixel.x}%`,
              top: `${pixel.y}%`,
              width: `${pixel.size}px`,
              height: `${pixel.size}px`,
              '--pixel-opacity': pixel.opacity,
              '--pixel-mid': pixel.opacity * 0.72,
              '--pixel-x': `${pixel.driftX}px`,
              '--pixel-y': `${pixel.driftY}px`,
              '--pixel-out-x': `${pixel.driftX * -0.42}px`,
              '--pixel-out-y': `${pixel.driftY * 0.5}px`,
              animationDelay: `${pixel.delay}s`,
              animationDuration: `${pixel.duration}s`
            }}
          />
        ))}
      </div>

      <div className="depth-layer processor-fog-layer absolute inset-0">
        <motion.div
          className="processor-fog processor-fog-one absolute inset-x-[-18%] bottom-[-26%] h-[42rem]"
          animate={{ x: ['-4%', '5%', '-1%', '-4%'], opacity: [0.16, 0.3, 0.2, 0.16] }}
          transition={{ duration: 56, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="processor-fog processor-fog-two absolute inset-x-[-14%] top-[12%] h-[30rem]"
          animate={{ x: ['4%', '-4%', '2%', '4%'], opacity: [0.08, 0.18, 0.12, 0.08] }}
          transition={{ duration: 72, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>

      <div className="processor-scan-wave absolute inset-x-0 top-0 h-24" />
      <div className="processor-mouse-spotlight absolute inset-0" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,transparent_0%,transparent_34%,rgba(0,0,0,0.44)_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(2,5,13,0.28)_0%,transparent_24%,rgba(0,0,0,0.46)_100%)]" />
    </div>
  );
}
