/* Dotted map of Manhattan, turned so the island stands upright; dots follow the street grid. */
const COAST: [number, number][] = [
  [40.7003, -74.015], [40.706, -74.019], [40.716, -74.016], [40.729, -74.011], [40.742, -74.009], [40.755, -74.007],
  [40.768, -73.996], [40.78, -73.988], [40.793, -73.978], [40.807, -73.968], [40.822, -73.959], [40.838, -73.95],
  [40.852, -73.944], [40.865, -73.933], [40.873, -73.927], [40.879, -73.923], [40.877, -73.912], [40.871, -73.911],
  [40.861, -73.918], [40.848, -73.928], [40.835, -73.934], [40.82, -73.934], [40.808, -73.933], [40.8, -73.929],
  [40.793, -73.931], [40.784, -73.941], [40.774, -73.943], [40.762, -73.956], [40.75, -73.968], [40.74, -73.972],
  [40.73, -73.972], [40.72, -73.973], [40.711, -73.977], [40.708, -73.996], [40.704, -74.006], [40.701, -74.012],
];
const HQ: [number, number] = [40.7549, -73.984];
const LAT0 = 40.79, LON0 = -73.96, COS = Math.cos((LAT0 * Math.PI) / 180), A = (-29 * Math.PI) / 180;

const toXY = ([lat, lon]: [number, number]): [number, number] => {
  const x = (lon - LON0) * COS, y = -(lat - LAT0);
  return [x * Math.cos(A) - y * Math.sin(A), x * Math.sin(A) + y * Math.cos(A)];
};
const poly = COAST.map(toXY);
const inside = (x: number, y: number) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
const VW = 400, VH = 500, PAD = 34;
const scale = Math.min((VW - PAD * 2) / (maxX - minX), (VH - PAD * 2) / (maxY - minY));
const ox = (VW - (maxX - minX) * scale) / 2, oy = (VH - (maxY - minY) * scale) / 2;
const toV = (x: number, y: number): [number, number] => [ox + (x - minX) * scale, oy + (y - minY) * scale];

const STEP = 6.5;
const DOTS: [number, number][] = [];
for (let vy = PAD / 2; vy < VH; vy += STEP) {
  for (let vx = PAD / 2; vx < VW; vx += STEP) {
    const x = (vx - ox) / scale + minX, y = (vy - oy) / scale + minY;
    if (inside(x, y)) DOTS.push([vx, vy]);
  }
}
const [hx, hy] = toV(...toXY(HQ));
const path = 'M' + DOTS.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}h0`).join('M');

export function ManhattanMap() {
  return (
    <div className="map" role="img" aria-label="Map of Manhattan, New York, marking Maval Tech">
      <svg viewBox={`0 0 ${VW} ${VH}`}>
        <path d={path} className="land" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" opacity=".55" style={{ color: 'var(--ink)' }} />
        <text className="river" x="40" y="250" transform="rotate(-90 40 250)" textAnchor="middle">HUDSON RIVER</text>
        <text className="river" x="362" y="320" transform="rotate(90 362 320)" textAnchor="middle">EAST RIVER</text>
        <circle className="ping" cx={hx} cy={hy} r="12" />
        <circle className="ping b" cx={hx} cy={hy} r="12" />
        <circle cx={hx} cy={hy} r="6" fill="var(--acc)" />
        <circle cx={hx} cy={hy} r="2.2" fill="var(--on-acc)" />
        <line x1={hx + 9} y1={hy} x2={hx + 40} y2={hy} stroke="var(--acc)" strokeWidth="1.2" />
        <text className="tag" x={hx + 46} y={hy - 2}>MAVAL TECH</text>
        <text className="tag2" x={hx + 46} y={hy + 13}>Manhattan, NY</text>
      </svg>
    </div>
  );
}
