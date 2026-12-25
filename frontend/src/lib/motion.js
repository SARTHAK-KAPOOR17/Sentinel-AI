// Some people get dizzy from moving pages, and say so in the settings of their system.
export const wantsLessMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
