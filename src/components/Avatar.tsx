/* Illustrated person avatars (not photos), deterministic from a seed. Female or male per case. */
const SKIN = ['#F5D0B0', '#E8B48C', '#C98E62', '#9C6A44', '#6E4A30'];
const HAIR = ['#141414', '#2B1E16', '#4A2F1E', '#7A4A26', '#B07A3C', '#5A5A60'];
const BG = ['#1E1E24', '#2A2418', '#1A2230', '#241A22', '#1C2620'];
const SHIRT = ['#FFB224', '#E9E9EC', '#3B3F4A', '#8FB3FF', '#C2563A'];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function PersonAvatar({ seed, gender, size = 44 }: { seed: string; gender?: 'm' | 'f'; size?: number }) {
  const h = hash(seed);
  const pick = <T,>(a: T[], k: number) => a[(h >>> k) % a.length];
  const g = gender ?? ((h & 1) === 0 ? 'f' : 'm');
  const skin = pick(SKIN, 3), hair = pick(HAIR, 7), bg = pick(BG, 11), shirt = pick(SHIRT, 15);
  const style = (h >>> 19) % 3;
  const beard = g === 'm' && ((h >>> 23) & 3) === 0;
  return (
    <span className="pav" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 64 64">
        <rect width="64" height="64" fill={bg} />
        {g === 'f' && style !== 2 && <path d={style === 0 ? 'M14 30c0-14 8-20 18-20s18 6 18 20v22H14z' : 'M16 30c0-13 7-19 16-19s16 6 16 19v8H16z'} fill={hair} />}
        <path d="M10 64c2-11 11-16 22-16s20 5 22 16z" fill={shirt} />
        <rect x="27" y="38" width="10" height="10" rx="3" fill={skin} />
        <ellipse cx="32" cy="29" rx="11" ry="12.5" fill={skin} />
        {g === 'f' ? (
          <>
            <path d="M20.5 27c1-9 6-13 11.5-13s10.5 4 11.5 13c-4-1-8-4-10-8-2 4-7 7-13 8z" fill={hair} />
            {style === 2 && <circle cx="32" cy="13" r="6" fill={hair} />}
          </>
        ) : (
          <path
            d={style === 0 ? 'M20.5 26c0-8 5-12.5 11.5-12.5S43.5 18 43.5 26c-2-3-6-5-11.5-5s-9.5 2-11.5 5z' : style === 1 ? 'M20.5 27c-.5-9 5-14 12-14 6 0 11 4 11 11-4-2-9-3-14-2-3 1-6 2.5-9 5z' : 'M21.5 24c1-6 5-9.5 10.5-9.5s9.5 3.5 10.5 9.5c-3-1.5-6.5-2.2-10.5-2.2s-7.5.7-10.5 2.2z'}
            fill={hair}
          />
        )}
        {beard && <path d="M21.5 31c1 8 5 11 10.5 11s9.5-3 10.5-11c-2 3-5 4-10.5 4s-8.5-1-10.5-4z" fill={hair} opacity=".9" />}
        <circle cx="27.5" cy="29.5" r="1.4" fill="#141414" />
        <circle cx="36.5" cy="29.5" r="1.4" fill="#141414" />
        <path d="M28.5 35c2 1.6 5 1.6 7 0" stroke="#141414" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      </svg>
    </span>
  );
}
