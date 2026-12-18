import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/* Maval mark: the M from the seal, extruded in 3D (front face in ink, back face in amber). No circle around it. */
export const Logo = (p: P) => (
  <svg viewBox="0 0 48 48" aria-hidden="true" {...p}>
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 33V8l13.5 10.6L42 8v25M15 14l13.5 10.6L42 14" stroke="var(--acc)" strokeWidth="1.8" />
      <path d="M8 40l7-7M8 15l7-7M21.5 25.6l7-7M35 15l7-7M35 40l7-7" stroke="currentColor" strokeWidth="1.2" opacity=".45" />
      <path d="M8 40V15l13.5 10.6L35 15v25M8 21l13.5 10.6L35 21" stroke="currentColor" strokeWidth="3.6" />
    </g>
  </svg>
);

/* Four-point spark, used in the services ticker. */
export const Spark = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}>
    <path d="M12 1.5c.7 5.4 3.9 9.1 10.5 10.5C15.9 13.4 12.7 17.1 12 22.5 11.3 17.1 8.1 13.4 1.5 12 8.1 10.6 11.3 6.9 12 1.5z" fill="currentColor" />
  </svg>
);

export const Plane = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}>
    <path {...line} strokeWidth={1.8} d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
  </svg>
);
export const Arrow = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}><path {...line} d="M5 12h14M13 6l6 6-6 6" /></svg>
);
export const LinkIcon = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}>
    <path {...line} d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
  </svg>
);
export const Phone = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}>
    <path {...line} d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
  </svg>
);
export const PhoneOff = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}>
    <path {...line} d="M10.7 13.3a16 16 0 0 0 3.4 2.6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 3.1 4.2 2 2 0 0 1 5.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L9 9.9M22 2 2 22" />
  </svg>
);
export const Heart = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}>
    <path {...line} d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z" />
  </svg>
);
export const Bubble = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}><path {...line} d="M7.9 20A9 9 0 1 0 4 16.1L2 22z" /></svg>
);
export const Pin = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}><path {...line} d="M12 17v5M9 10.8V5h6v5.8l2 2.2v2H7v-2zM8 5h8" /></svg>
);
export const Palm = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}>
    <path {...line} d="M13 8c0-2.8-2.2-5-5-5M13 8c2-3 6-3 8-1M13 8c-3-1-7 0-8 3M13 8c3 0 6 2 6 5M13 8l-2 13" />
  </svg>
);
export const Close = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}><path {...line} strokeWidth={2.2} d="M6 6l12 12M18 6 6 18" /></svg>
);
export const Minus = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}><path {...line} strokeWidth={2.2} d="M5 12h14" /></svg>
);
export const Mic = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}>
    <rect {...line} x="9" y="2" width="6" height="12" rx="3" />
    <path {...line} d="M5 10a7 7 0 0 0 14 0M12 17v5" />
  </svg>
);
export const Send = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}><path {...line} d="M22 2 11 13M22 2l-7 20-4-9-9-4z" /></svg>
);
export const Check = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}><path {...line} strokeWidth={3} d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);
export const Moon = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}><path {...line} d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
);
export const Sun = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...p}>
    <circle {...line} cx="12" cy="12" r="4.5" />
    <path {...line} d="M12 1.5v2.5M12 20v2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M1.5 12H4M20 12h2.5M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8" />
  </svg>
);
export const HeartSolid = ({ full }: { full: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z" fill={full ? '#F0565B' : 'currentColor'} opacity={full ? 1 : 0.2} />
  </svg>
);
