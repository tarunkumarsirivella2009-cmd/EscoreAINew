import { useState } from 'react';

export function DifferentiationTangentSim() {
  const [x0, setX0] = useState(1.2);
  const [fnType, setFnType] = useState<'quad' | 'cubic' | 'sin'>('quad');

  const f = (x: number) => (fnType === 'quad' ? 0.5 * x * x : fnType === 'cubic' ? 0.25 * x * x * x - x : Math.sin(x) * 2);
  const df = (x: number) => (fnType === 'quad' ? x : fnType === 'cubic' ? 0.75 * x * x - 1 : Math.cos(x) * 2);
  const label = fnType === 'quad' ? 'f(x) = 0.5x²' : fnType === 'cubic' ? 'f(x) = 0.25x³ − x' : 'f(x) = 2sin(x)';

  const toX = (x: number) => 260 + x * 58;
  const toY = (y: number) => 165 - y * 36;

  const curvePts: string[] = [];
  for (let x = -3.8; x <= 3.8; x += 0.1) {
    curvePts.push(`${toX(x).toFixed(1)},${toY(f(x)).toFixed(1)}`);
  }

  const y0 = f(x0);
  const slope = df(x0);
  const tL = x0 - 1.6;
  const tR = x0 + 1.6;

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        <svg viewBox="0 0 520 300" className="w-full h-auto block" role="img" aria-label="Interactive tangent line and slope graph">
          {/* Grid */}
          {[-3, -2, -1, 0, 1, 2, 3].map((gx) => (
            <line key={`gx-${gx}`} x1={toX(gx)} y1="15" x2={toX(gx)} y2="285" stroke="#1e293b" strokeWidth="1" />
          ))}
          {[-3, -2, -1, 0, 1, 2, 3].map((gy) => (
            <line key={`gy-${gy}`} x1="20" y1={toY(gy)} x2="500" y2={toY(gy)} stroke="#1e293b" strokeWidth="1" />
          ))}
          {/* Axes */}
          <line x1="20" y1={toY(0)} x2="500" y2={toY(0)} stroke="#64748b" strokeWidth="1.5" />
          <line x1={toX(0)} y1="15" x2={toX(0)} y2="285" stroke="#64748b" strokeWidth="1.5" />
          {/* Curve */}
          <polyline points={curvePts.join(' ')} fill="none" stroke="#38bdf8" strokeWidth="3" />
          {/* Tangent line */}
          <line
            x1={toX(tL)}
            y1={toY(y0 + slope * (tL - x0))}
            x2={toX(tR)}
            y2={toY(y0 + slope * (tR - x0))}
            stroke="#facc15"
            strokeWidth="2.5"
          />
          {/* Slope triangle */}
          <line x1={toX(x0)} y1={toY(y0)} x2={toX(x0 + 0.8)} y2={toY(y0)} stroke="#4ade80" strokeDasharray="3 3" strokeWidth="2" />
          <line x1={toX(x0 + 0.8)} y1={toY(y0)} x2={toX(x0 + 0.8)} y2={toY(y0 + slope * 0.8)} stroke="#fb7185" strokeDasharray="3 3" strokeWidth="2" />
          {/* Point */}
          <circle cx={toX(x0)} cy={toY(y0)} r="6" fill="#facc15" stroke="#0f172a" strokeWidth="2" />
          <text x="18" y="28" fill="#67e8f9" fontSize="12" fontWeight="700">{label}</text>
          <text x="18" y="48" fill="#fde047" fontSize="12" fontWeight="700">
            f′({x0.toFixed(1)}) = {slope.toFixed(2)}  (slope m)
          </text>
          <text x="18" y="282" fill="#94a3b8" fontSize="10.5">
            Point: ({x0.toFixed(1)}, {y0.toFixed(2)}) · Tangent: y = {slope.toFixed(2)}x {y0 - slope * x0 >= 0 ? '+' : '−'} {Math.abs(y0 - slope * x0).toFixed(2)}
          </text>
        </svg>
      </div>
      <div className="grid sm:grid-cols-2 gap-4 items-end">
        <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span className="flex justify-between"><span>Move point x₀</span><span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">{x0.toFixed(1)}</span></span>
          <input type="range" min={-2.8} max={2.8} step={0.1} value={x0} onChange={(e) => setX0(Number(e.target.value))} className="w-full accent-cyan-500" />
        </label>
        <div className="flex gap-1.5">
          {([['quad', '0.5x²'], ['cubic', '0.25x³−x'], ['sin', '2sin(x)']] as const).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFnType(id)}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                fnType === id ? 'bg-cyan-600 text-white border-cyan-600' : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function IntegrationAreaSim() {
  const [upperB, setUpperB] = useState(3.0);
  const [rects, setRects] = useState(8);
  const f = (x: number) => 0.3 * x * x + 0.6;
  const exact = (0.3 * upperB * upperB * upperB) / 3 + 0.6 * upperB;
  const dx = upperB / rects;
  let riemann = 0;
  for (let i = 0; i < rects; i++) {
    riemann += f((i + 0.5) * dx) * dx;
  }

  const toX = (x: number) => 60 + x * 95;
  const toY = (y: number) => 245 - y * 48;
  const pts: string[] = [];
  for (let x = 0; x <= 4.2; x += 0.1) pts.push(`${toX(x).toFixed(1)},${toY(f(x)).toFixed(1)}`);

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        <svg viewBox="0 0 520 290" className="w-full h-auto block" role="img" aria-label="Area under a curve Riemann sum">
          <line x1="40" y1={toY(0)} x2="495" y2={toY(0)} stroke="#64748b" strokeWidth="1.5" />
          <line x1={toX(0)} y1="20" x2={toX(0)} y2="260" stroke="#64748b" strokeWidth="1.5" />
          {/* Rectangles */}
          {Array.from({ length: rects }).map((_, i) => {
            const xL = i * dx;
            const h = f((i + 0.5) * dx);
            return (
              <rect
                key={i}
                x={toX(xL)}
                y={toY(h)}
                width={Math.max(1, dx * 95 - 1)}
                height={toY(0) - toY(h)}
                fill="#06b6d4"
                fillOpacity="0.38"
                stroke="#22d3ee"
                strokeWidth="0.8"
              />
            );
          })}
          <polyline points={pts.join(' ')} fill="none" stroke="#facc15" strokeWidth="3" />
          <text x="18" y="28" fill="#67e8f9" fontSize="12" fontWeight="700">∫₀^{upperB.toFixed(1)} (0.3x² + 0.6) dx</text>
          <text x="18" y="48" fill="#4ade80" fontSize="11.5" fontWeight="700">
            Exact Area = {exact.toFixed(3)} · Riemann ({rects}) = {riemann.toFixed(3)}
          </text>
          <text x="18" y="274" fill="#94a3b8" fontSize="10.5">Approximation error: {Math.abs(exact - riemann).toFixed(4)} sq units</text>
        </svg>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span className="flex justify-between"><span>Upper limit (b)</span><span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">{upperB.toFixed(1)}</span></span>
          <input type="range" min={1.0} max={4.0} step={0.2} value={upperB} onChange={(e) => setUpperB(Number(e.target.value))} className="w-full accent-cyan-500" />
        </label>
        <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span className="flex justify-between"><span>Rectangles (n)</span><span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">{rects}</span></span>
          <input type="range" min={2} max={36} step={2} value={rects} onChange={(e) => setRects(Number(e.target.value))} className="w-full accent-blue-500" />
        </label>
      </div>
    </div>
  );
}

export function MatricesTransformSim() {
  const [a, setA] = useState(1.2);
  const [b, setB] = useState(0.5);
  const [c, setC] = useState(0.2);
  const [d, setD] = useState(1.1);
  const det = a * d - b * c;
  const cx = 260;
  const cy = 150;
  const s = 54;
  const map = (x: number, y: number): [number, number] => [cx + (a * x + b * y) * s, cy - (c * x + d * y) * s];
  const p0 = map(0, 0);
  const p1 = map(1, 0);
  const p2 = map(1, 1);
  const p3 = map(0, 1);

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        <svg viewBox="0 0 520 290" className="w-full h-auto block" role="img" aria-label="2x2 matrix linear transformation">
          <line x1="20" y1={cy} x2="500" y2={cy} stroke="#334155" strokeWidth="1.5" />
          <line x1={cx} y1="15" x2={cx} y2="275" stroke="#334155" strokeWidth="1.5" />
          {/* Original unit square */}
          <rect x={cx} y={cy - s} width={s} height={s} fill="none" stroke="#64748b" strokeDasharray="4 4" strokeWidth="1.2" />
          {/* Transformed parallelogram */}
          <polygon
            points={`${p0[0]},${p0[1]} ${p1[0]},${p1[1]} ${p2[0]},${p2[1]} ${p3[0]},${p3[1]}`}
            fill={det >= 0 ? '#06b6d4' : '#f43f5e'}
            fillOpacity="0.28"
            stroke={det >= 0 ? '#22d3ee' : '#fb7185'}
            strokeWidth="2"
          />
          <line x1={p0[0]} y1={p0[1]} x2={p1[0]} y2={p1[1]} stroke="#22d3ee" strokeWidth="3" />
          <line x1={p0[0]} y1={p0[1]} x2={p3[0]} y2={p3[1]} stroke="#a78bfa" strokeWidth="3" />
          <text x="18" y="28" fill="#67e8f9" fontSize="12" fontWeight="700">
            A = [[{a.toFixed(1)}, {b.toFixed(1)}], [{c.toFixed(1)}, {d.toFixed(1)}]]
          </text>
          <text x="18" y="48" fill={Math.abs(det) < 0.05 ? '#fb7185' : '#4ade80'} fontSize="12" fontWeight="700">
            det(A) = {det.toFixed(2)} {Math.abs(det) < 0.05 ? '(Singular — flat!)' : det < 0 ? '(Orientation flipped)' : '(Area scale)'}
          </text>
        </svg>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        {[['a', a, setA], ['b', b, setB], ['c', c, setC], ['d', d, setD]].map(([lbl, val, setter]) => (
          <label key={lbl as string} className="space-y-1 text-slate-700 dark:text-slate-300 font-medium">
            <span className="flex justify-between"><span>{lbl as string}</span><span className="font-mono font-bold">{(val as number).toFixed(1)}</span></span>
            <input type="range" min={-1.8} max={2.0} step={0.1} value={val as number} onChange={(e) => (setter as (n: number) => void)(Number(e.target.value))} className="w-full accent-cyan-500" />
          </label>
        ))}
      </div>
    </div>
  );
}

export function TrigonometryUnitCircleSim() {
  const [deg, setDeg] = useState(45);
  const rad = (deg * Math.PI) / 180;
  const cx = 125;
  const cy = 150;
  const r = 86;
  const px = cx + r * Math.cos(rad);
  const py = cy - r * Math.sin(rad);

  const wavePts: string[] = [];
  for (let d = 0; d <= 360; d += 6) {
    wavePts.push(`${(250 + (d / 360) * 240).toFixed(1)},${(cy - r * Math.sin((d * Math.PI) / 180)).toFixed(1)}`);
  }
  const wx = 250 + (deg / 360) * 240;

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        <svg viewBox="0 0 520 290" className="w-full h-auto block" role="img" aria-label="Unit circle and sine wave projection">
          {/* Unit circle axes */}
          <line x1="25" y1={cy} x2="225" y2={cy} stroke="#475569" strokeWidth="1.2" />
          <line x1={cx} y1="45" x2={cx} y2="255" stroke="#475569" strokeWidth="1.2" />
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="#64748b" strokeWidth="1.8" />
          {/* cos & sin legs */}
          <line x1={cx} y1={cy} x2={px} y2={cy} stroke="#38bdf8" strokeWidth="3" />
          <line x1={px} y1={cy} x2={px} y2={py} stroke="#4ade80" strokeWidth="3" />
          <line x1={cx} y1={cy} x2={px} y2={py} stroke="#facc15" strokeWidth="2.5" />
          <circle cx={px} cy={py} r="5.5" fill="#facc15" />
          {/* Projection dashed link */}
          <line x1={px} y1={py} x2={wx} y2={py} stroke="#4ade80" strokeDasharray="3 4" strokeWidth="1.4" />
          {/* Wave graph */}
          <line x1="250" y1={cy} x2="495" y2={cy} stroke="#475569" strokeWidth="1.2" />
          <polyline points={wavePts.join(' ')} fill="none" stroke="#4ade80" strokeWidth="2.5" />
          <circle cx={wx} cy={py} r="5" fill="#4ade80" stroke="#0f172a" strokeWidth="1.5" />
          <text x="18" y="28" fill="#fde047" fontSize="12" fontWeight="700">θ = {deg}° ({rad.toFixed(2)} rad)</text>
          <text x="250" y="28" fill="#67e8f9" fontSize="11.5" fontWeight="700">
            cos θ = {Math.cos(rad).toFixed(3)} · sin θ = {Math.sin(rad).toFixed(3)}
          </text>
          <text x="250" y="268" fill="#94a3b8" fontSize="10.5">0°</text>
          <text x="366" y="268" fill="#94a3b8" fontSize="10.5">180°</text>
          <text x="474" y="268" fill="#94a3b8" fontSize="10.5">360°</text>
        </svg>
      </div>
      <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span className="flex justify-between"><span>Rotate angle θ</span><span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">{deg}°</span></span>
        <input type="range" min={0} max={360} step={1} value={deg} onChange={(e) => setDeg(Number(e.target.value))} className="w-full accent-cyan-500" />
      </label>
    </div>
  );
}
