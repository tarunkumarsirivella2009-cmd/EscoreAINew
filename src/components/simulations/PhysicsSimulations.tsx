import { useState } from 'react';

export function TotalInternalReflectionSim() {
  const [angleDeg, setAngleDeg] = useState(32);
  const [medium, setMedium] = useState<'glass' | 'water' | 'diamond'>('glass');
  const nMap = { glass: { label: 'Glass (n = 1.50)', n1: 1.5 }, water: { label: 'Water (n = 1.33)', n1: 1.33 }, diamond: { label: 'Diamond (n = 2.42)', n1: 2.42 } };
  const n1 = nMap[medium].n1;
  const n2 = 1.0;
  const critRad = Math.asin(n2 / n1);
  const critDeg = (critRad * 180) / Math.PI;
  const incRad = (angleDeg * Math.PI) / 180;
  const sinTheta2 = (n1 * Math.sin(incRad)) / n2;
  const isTIR = sinTheta2 > 1.0001;
  const isCritical = Math.abs(sinTheta2 - 1) <= 0.015;
  const refDeg = isTIR ? angleDeg : (Math.asin(Math.min(1, sinTheta2)) * 180) / Math.PI;
  const refRad = (refDeg * Math.PI) / 180;

  const cx = 260;
  const cy = 155;
  const len = 122;
  const incX = cx - len * Math.sin(incRad);
  const incY = cy + len * Math.cos(incRad);
  const reflX = cx + len * Math.sin(incRad);
  const reflY = cy + len * Math.cos(incRad);
  const refrX = isCritical ? cx + len : cx + len * Math.sin(refRad);
  const refrY = isCritical ? cy : cy - len * Math.cos(refRad);

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        <svg viewBox="0 0 520 310" className="w-full h-auto block" role="img" aria-label="Total internal reflection ray diagram">
          <defs>
            <linearGradient id="tir-denser" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0e7490" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          {/* Upper rarer medium: Air */}
          <rect x="0" y="0" width="520" height={cy} fill="#0f172a" />
          <text x="16" y="24" fill="#94a3b8" fontSize="11" fontWeight="600">AIR (n₂ = 1.00 — Rarer medium)</text>
          {/* Lower denser medium */}
          <rect x="0" y={cy} width="520" height={310 - cy} fill="url(#tir-denser)" />
          <text x="16" y={cy + 22} fill="#67e8f9" fontSize="11" fontWeight="600">{medium.toUpperCase()} (n₁ = {n1.toFixed(2)} — Denser medium)</text>
          {/* Boundary */}
          <line x1="0" y1={cy} x2="520" y2={cy} stroke="#38bdf8" strokeWidth="2" />
          {/* Normal line */}
          <line x1={cx} y1="20" x2={cx} y2="290" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="5 5" />
          <text x={cx + 6} y="34" fill="#cbd5e1" fontSize="10" fontWeight="600">Normal</text>
          {/* Incident ray */}
          <line x1={incX} y1={incY} x2={cx} y2={cy} stroke="#facc15" strokeWidth="3.5" strokeLinecap="round" />
          <text x={Math.max(12, incX - 58)} y={Math.min(295, incY + 4)} fill="#fde047" fontSize="11" fontWeight="700">θ₁ = {angleDeg}°</text>
          {/* Reflected ray (strong during TIR, faint otherwise) */}
          <line
            x1={cx}
            y1={cy}
            x2={reflX}
            y2={reflY}
            stroke={isTIR ? '#facc15' : '#fde047'}
            strokeWidth={isTIR ? '3.5' : '1.4'}
            strokeOpacity={isTIR ? 1 : 0.35}
            strokeDasharray={isTIR ? undefined : '4 4'}
            strokeLinecap="round"
          />
          {isTIR && (
            <text x={Math.min(420, reflX - 8)} y={Math.min(295, reflY + 4)} fill="#fde047" fontSize="11" fontWeight="700">
              Reflected ({angleDeg}°)
            </text>
          )}
          {/* Refracted ray when not TIR */}
          {!isTIR && (
            <>
              <line x1={cx} y1={cy} x2={refrX} y2={refrY} stroke="#22d3ee" strokeWidth="3" strokeLinecap="round" />
              <text x={Math.min(410, refrX + 6)} y={Math.max(24, refrY - 6)} fill="#67e8f9" fontSize="11" fontWeight="700">
                θ₂ = {isCritical ? '90.0' : refDeg.toFixed(1)}°
              </text>
            </>
          )}
          <circle cx={cx} cy={cy} r="5" fill="#ffffff" />
          {/* Live status pill */}
          <rect x="330" y="14" width="176" height="28" rx="8" fill={isTIR ? '#065f46' : isCritical ? '#92400e' : '#1e3a8a'} />
          <text x="418" y="32" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="700">
            {isTIR ? 'TOTAL INTERNAL REFLECTION' : isCritical ? 'CRITICAL ANGLE REACHED' : 'REFRACTION INTO AIR'}
          </text>
        </svg>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span className="flex justify-between">
            <span>Angle of incidence (θ₁)</span>
            <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">{angleDeg}°</span>
          </span>
          <input type="range" min={5} max={80} value={angleDeg} onChange={(e) => setAngleDeg(Number(e.target.value))} className="w-full accent-cyan-500" />
        </label>
        <div className="flex items-end gap-2">
          {(['water', 'glass', 'diamond'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMedium(m)}
              className={`flex-1 py-2 px-2 text-xs font-semibold rounded-lg border cursor-pointer capitalize ${
                medium === m
                  ? 'bg-cyan-600 text-white border-cyan-600'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 text-center text-xs">
        <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/70">
          <p className="text-slate-500 dark:text-slate-400">Critical Angle (θc)</p>
          <p className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">{critDeg.toFixed(1)}°</p>
        </div>
        <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/70">
          <p className="text-slate-500 dark:text-slate-400">Condition</p>
          <p className="font-semibold text-cyan-700 dark:text-cyan-300 mt-0.5">{isTIR ? 'θ₁ > θc (TIR)' : isCritical ? 'θ₁ ≈ θc' : 'θ₁ < θc'}</p>
        </div>
        <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/70">
          <p className="text-slate-500 dark:text-slate-400">Outgoing Ray</p>
          <p className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">{isTIR ? `Reflected ${angleDeg}°` : `θ₂ = ${refDeg.toFixed(1)}°`}</p>
        </div>
      </div>
    </div>
  );
}

export function FiberOpticsSim() {
  const [launchDeg, setLaunchDeg] = useState(14);
  const [nCore, setNCore] = useState(1.50);
  const nClad = 1.44;
  const na = Math.sqrt(Math.max(0.001, nCore * nCore - nClad * nClad));
  const acceptDeg = (Math.asin(Math.min(1, na)) * 180) / Math.PI;
  const trapped = launchDeg <= acceptDeg;

  const yTop = 105;
  const yBot = 205;
  const yMid = 155;
  const stepX = Math.max(48, Math.round(92 - launchDeg * 1.8));
  const points: string[] = [`72,${yMid}`];
  let curX = 72;
  let goingUp = true;
  if (trapped) {
    while (curX < 470) {
      curX = Math.min(480, curX + stepX);
      points.push(`${curX},${goingUp ? yTop + 4 : yBot - 4}`);
      goingUp = !goingUp;
    }
  } else {
    points.push(`${165},${yTop + 2}`, `${240},${42}`);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        <svg viewBox="0 0 520 310" className="w-full h-auto block" role="img" aria-label="Optical fiber cross-section and light propagation">
          {/* Protective Jacket */}
          <rect x="70" y="55" width="420" height="200" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />
          {/* Cladding */}
          <rect x="70" y="78" width="420" height="154" fill="#172554" />
          {/* Core */}
          <rect x="70" y={yTop} width="420" height={yBot - yTop} fill="#0e7490" fillOpacity="0.48" stroke="#38bdf8" strokeWidth="1.5" />
          {/* Labels */}
          <text x="275" y="70" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="600">PROTECTIVE JACKET</text>
          <text x="275" y="95" textAnchor="middle" fill="#93c5fd" fontSize="10" fontWeight="600">CLADDING (n₂ = {nClad.toFixed(2)})</text>
          <text x="275" y="222" textAnchor="middle" fill="#93c5fd" fontSize="10" fontWeight="600">CLADDING (n₂ = {nClad.toFixed(2)})</text>
          <text x="415" y="160" textAnchor="middle" fill="#a5f3fc" fontSize="11" fontWeight="700">CORE (n₁ = {nCore.toFixed(2)})</text>
          {/* Acceptance cone */}
          <polygon points={`72,${yMid} 14,122 14,188`} fill="#22d3ee" fillOpacity="0.14" stroke="#22d3ee" strokeOpacity="0.5" strokeDasharray="3 3" />
          {/* Incoming ray */}
          <line x1="16" y1={yMid + launchDeg * 1.15} x2="72" y2={yMid} stroke="#facc15" strokeWidth="3" />
          {/* Guided or leaking ray */}
          <polyline points={points.join(' ')} fill="none" stroke={trapped ? '#22d3ee' : '#f43f5e'} strokeWidth="3.2" strokeLinejoin="round" strokeLinecap="round" />
          <text x="20" y="28" fill="#ffffff" fontSize="12" fontWeight="700">
            {trapped ? 'Signal Trapped via Repeated TIR' : 'Launch Angle Exceeds Cone — Light Escapes!'}
          </text>
          <text x="20" y="286" fill="#94a3b8" fontSize="11">
            Launch: {launchDeg}° · Acceptance half-angle (θ_max): {acceptDeg.toFixed(1)}° · NA: {na.toFixed(3)}
          </text>
        </svg>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span className="flex justify-between">
            <span>Launch angle</span>
            <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">{launchDeg}°</span>
          </span>
          <input type="range" min={2} max={42} value={launchDeg} onChange={(e) => setLaunchDeg(Number(e.target.value))} className="w-full accent-cyan-500" />
        </label>
        <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span className="flex justify-between">
            <span>Core Refractive Index (n₁)</span>
            <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">{nCore.toFixed(2)}</span>
          </span>
          <input type="range" min={1.46} max={1.62} step={0.01} value={nCore} onChange={(e) => setNCore(Number(e.target.value))} className="w-full accent-blue-500" />
        </label>
      </div>
    </div>
  );
}

export function SemiconductorPnSim() {
  const [biasV, setBiasV] = useState(0); // -3 reverse to +1.2 forward
  const isForward = biasV > 0.25;
  const isReverse = biasV < -0.25;
  const depletionHalf = Math.max(10, Math.min(72, Math.round(42 - biasV * 22)));
  const conducting = biasV >= 0.7;
  const currentMa = conducting ? ((biasV - 0.65) * 42).toFixed(1) : '0.0';

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        <svg viewBox="0 0 520 280" className="w-full h-auto block" role="img" aria-label="Semiconductor p-n junction diagram">
          {/* P-type */}
          <rect x="60" y="70" width={200 - depletionHalf} height="130" rx="8" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="1.5" />
          <text x="115" y="96" fill="#bfdbfe" fontSize="12" fontWeight="700">P-TYPE (Holes +)</text>
          {/* N-type */}
          <rect x={260 + depletionHalf} y="70" width={200 - depletionHalf} height="130" rx="8" fill="#0f766e" stroke="#2dd4bf" strokeWidth="1.5" />
          <text x="355" y="96" fill="#ccfbf1" fontSize="12" fontWeight="700">N-TYPE (e⁻)</text>
          {/* Depletion region */}
          <rect x={260 - depletionHalf} y="70" width={depletionHalf * 2} height="130" fill="#334155" fillOpacity="0.85" stroke="#f59e0b" strokeDasharray="4 4" strokeWidth="1.5" />
          <text x="260" y="138" textAnchor="middle" fill="#fde68a" fontSize="10" fontWeight="700">DEPLETION</text>
          <text x="260" y="152" textAnchor="middle" fill="#fde68a" fontSize="10" fontWeight="700">ZONE</text>
          {/* Holes */}
          {[95, 130, 165].map((x) =>
            [125, 162].map((y) => (
              <circle key={`h-${x}-${y}`} cx={x + (isForward ? 26 : isReverse ? -12 : 0)} cy={y} r="7" fill="none" stroke="#93c5fd" strokeWidth="2" />
            )),
          )}
          {/* Electrons */}
          {[355, 390, 425].map((x) =>
            [125, 162].map((y) => (
              <circle key={`e-${x}-${y}`} cx={x + (isForward ? -26 : isReverse ? 12 : 0)} cy={y} r="6" fill="#2dd4bf" />
            )),
          )}
          {/* Wires */}
          <line x1="20" y1="135" x2="60" y2="135" stroke="#94a3b8" strokeWidth="3" />
          <line x1="460" y1="135" x2="500" y2="135" stroke="#94a3b8" strokeWidth="3" />
          <text x="28" y="124" fill={isForward ? '#4ade80' : isReverse ? '#fb7185' : '#cbd5e1'} fontSize="13" fontWeight="700">
            {biasV > 0 ? '+' : biasV < 0 ? '−' : '0'}
          </text>
          <text x="482" y="124" fill={isForward ? '#fb7185' : isReverse ? '#4ade80' : '#cbd5e1'} fontSize="13" fontWeight="700">
            {biasV > 0 ? '−' : biasV < 0 ? '+' : '0'}
          </text>
          {/* Conducting arrow */}
          {conducting && (
            <line x1="120" y1="42" x2="400" y2="42" stroke="#4ade80" strokeWidth="3.5" strokeLinecap="round" markerEnd="url(#pn-arr)" />
          )}
          <defs>
            <marker id="pn-arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 z" fill="#4ade80" />
            </marker>
          </defs>
          <text x="260" y="29" textAnchor="middle" fill={conducting ? '#4ade80' : '#cbd5e1'} fontSize="11" fontWeight="700">
            {conducting ? `CONDUCTION ACTIVE · I ≈ ${currentMa} mA` : isReverse ? 'REVERSE BIAS — BARRIER WIDENED' : isForward ? 'FORWARD BIAS (BELOW 0.7V THRESHOLD)' : 'EQUILIBRIUM (V_bi ≈ 0.70 V)'}
          </text>
          <text x="260" y="246" textAnchor="middle" fill="#94a3b8" fontSize="11">
            Effective barrier: {Math.max(0, 0.7 - biasV).toFixed(2)} V · Depletion width index: {depletionHalf * 2}px
          </text>
        </svg>
      </div>
      <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span className="flex justify-between">
          <span>Applied Bias Voltage (Reverse ← 0 → Forward)</span>
          <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">{biasV > 0 ? `+${biasV.toFixed(1)}` : biasV.toFixed(1)} V</span>
        </span>
        <input type="range" min={-2.5} max={1.2} step={0.1} value={biasV} onChange={(e) => setBiasV(Number(e.target.value))} className="w-full accent-cyan-500" />
      </label>
    </div>
  );
}

export function HallEffectSim() {
  const [current, setCurrent] = useState(2.0);
  const [fieldB, setFieldB] = useState(0.5);
  const [carrier, setCarrier] = useState<'n' | 'p'>('n');
  const vhMv = (current * fieldB * 28.5).toFixed(1);

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        <svg viewBox="0 0 520 280" className="w-full h-auto block" role="img" aria-label="Hall effect experimental setup diagram">
          {/* Magnetic field crosses */}
          {[90, 165, 240, 315, 390].map((x) =>
            [45, 240].map((y) => (
              <text key={`b-${x}-${y}`} x={x} y={y} fill="#38bdf8" fillOpacity="0.65" fontSize="14" fontWeight="700">⊗</text>
            )),
          )}
          <text x="435" y="46" fill="#67e8f9" fontSize="11" fontWeight="700">B = {fieldB.toFixed(2)} T (into page)</text>
          {/* Conducting slab */}
          <rect x="85" y="95" width="350" height="90" rx="10" fill="#1e293b" stroke="#60a5fa" strokeWidth="2" />
          {/* Charge buildup on top and bottom edges */}
          {[135, 195, 255, 315, 375].map((x) => (
            <g key={`edge-${x}`}>
              <text x={x} y="114" textAnchor="middle" fill={carrier === 'n' ? '#38bdf8' : '#fb7185'} fontSize="15" fontWeight="800">
                {carrier === 'n' ? '−' : '+'}
              </text>
              <text x={x} y="177" textAnchor="middle" fill={carrier === 'n' ? '#fb7185' : '#38bdf8'} fontSize="15" fontWeight="800">
                {carrier === 'n' ? '+' : '−'}
              </text>
            </g>
          ))}
          {/* Current flow arrow */}
          <line x1="25" y1="140" x2="120" y2="140" stroke="#facc15" strokeWidth="3.5" />
          <polygon points="118,133 132,140 118,147" fill="#facc15" />
          <text x="20" y="128" fill="#fde047" fontSize="11" fontWeight="700">I = {current.toFixed(1)} A</text>
          {/* Deflection indicator */}
          <line x1="260" y1="145" x2="260" y2="122" stroke="#4ade80" strokeWidth="2.5" />
          <polygon points="254,124 260,113 266,124" fill="#4ade80" />
          <text x="272" y="138" fill="#4ade80" fontSize="10" fontWeight="700">F_L = q(v × B)</text>
          {/* Voltmeter readout */}
          <line x1="260" y1="95" x2="260" y2="62" stroke="#cbd5e1" strokeWidth="1.5" />
          <line x1="260" y1="185" x2="260" y2="215" stroke="#cbd5e1" strokeWidth="1.5" />
          <rect x="190" y="215" width="140" height="34" rx="8" fill="#0f766e" />
          <text x="260" y="236" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="700">
            V_H = {carrier === 'n' ? '−' : '+'}{vhMv} mV
          </text>
        </svg>
      </div>
      <div className="grid sm:grid-cols-3 gap-3 items-end">
        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span className="flex justify-between"><span>Current I</span><span className="font-mono font-bold">{current.toFixed(1)} A</span></span>
          <input type="range" min={0.5} max={5} step={0.1} value={current} onChange={(e) => setCurrent(Number(e.target.value))} className="w-full accent-cyan-500" />
        </label>
        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span className="flex justify-between"><span>Magnetic Field B</span><span className="font-mono font-bold">{fieldB.toFixed(2)} T</span></span>
          <input type="range" min={0.1} max={1.5} step={0.05} value={fieldB} onChange={(e) => setFieldB(Number(e.target.value))} className="w-full accent-blue-500" />
        </label>
        <div className="flex gap-1.5">
          {(['n', 'p'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setCarrier(t)}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                carrier === t ? 'bg-cyan-600 text-white border-cyan-600' : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {t}-type
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
