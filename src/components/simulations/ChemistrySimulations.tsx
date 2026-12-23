import { useState } from 'react';

const ELEMENTS = [
  { sym: 'H', name: 'Hydrogen', z: 1, n: 0, shells: [1] },
  { sym: 'C', name: 'Carbon', z: 6, n: 6, shells: [2, 4] },
  { sym: 'O', name: 'Oxygen', z: 8, n: 8, shells: [2, 6] },
  { sym: 'Na', name: 'Sodium', z: 11, n: 12, shells: [2, 8, 1] },
  { sym: 'Cl', name: 'Chlorine', z: 17, n: 18, shells: [2, 8, 7] },
];

export function AtomicStructureSim() {
  const [idx, setIdx] = useState(3);
  const el = ELEMENTS[idx];
  const cx = 260;
  const cy = 148;
  const radii = [48, 84, 118];

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        <svg viewBox="0 0 520 296" className="w-full h-auto block" role="img" aria-label={`Bohr model of ${el.name}`}>
          {el.shells.map((count, sIdx) => {
            const r = radii[sIdx];
            const isOuter = sIdx === el.shells.length - 1;
            return (
              <g key={sIdx}>
                <circle cx={cx} cy={cy} r={r} fill="none" stroke={isOuter ? '#22d3ee' : '#475569'} strokeWidth={isOuter ? '1.8' : '1.3'} strokeDasharray={isOuter ? undefined : '4 3'} />
                {Array.from({ length: count }).map((_, eIdx) => {
                  const ang = (eIdx / count) * Math.PI * 2 - Math.PI / 2;
                  return <circle key={eIdx} cx={cx + r * Math.cos(ang)} cy={cy + r * Math.sin(ang)} r={isOuter ? 6.5 : 5} fill={isOuter ? '#facc15' : '#38bdf8'} />;
                })}
              </g>
            );
          })}
          {/* Nucleus */}
          <circle cx={cx} cy={cy} r="24" fill="#be123c" stroke="#fda4af" strokeWidth="2" />
          <text x={cx} y={cy + 5} textAnchor="middle" fill="#ffffff" fontSize="14" fontWeight="800">{el.sym}</text>
          <text x="18" y="28" fill="#67e8f9" fontSize="12" fontWeight="700">{el.name} (Z = {el.z})</text>
          <text x="18" y="48" fill="#fde047" fontSize="11">Config: {el.shells.join(', ')} · Valence: {el.shells[el.shells.length - 1]} e⁻</text>
          <text x="18" y="276" fill="#94a3b8" fontSize="11">Protons: {el.z} · Neutrons: {el.n} · Electrons: {el.z}</text>
        </svg>
      </div>
      <div className="flex flex-wrap gap-2">
        {ELEMENTS.map((item, i) => (
          <button
            key={item.sym}
            type="button"
            onClick={() => setIdx(i)}
            className={`flex-1 min-w-[72px] py-2 px-2 text-xs font-semibold rounded-lg border cursor-pointer ${
              i === idx ? 'bg-cyan-600 text-white border-cyan-600' : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            {item.sym} ({item.z})
          </button>
        ))}
      </div>
    </div>
  );
}

export function ChemicalBondingSim() {
  const [mode, setMode] = useState<'ionic' | 'covalent' | 'double'>('ionic');
  const [progress, setProgress] = useState(100);
  const t = progress / 100;

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        <svg viewBox="0 0 520 260" className="w-full h-auto block" role="img" aria-label="Chemical bonding interactive diagram">
          {mode === 'ionic' && (
            <>
              <circle cx={165 - t * 18} cy="135" r="50" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="2" />
              <text x={165 - t * 18} y="140" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="800">Na{t > 0.7 ? '⁺' : ''}</text>
              <circle cx={355 + t * 18} cy="135" r="56" fill="#0f766e" stroke="#2dd4bf" strokeWidth="2" />
              <text x={355 + t * 18} y="140" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="800">Cl{t > 0.7 ? '⁻' : ''}</text>
              {/* Transferred electron */}
              <circle cx={215 + t * 90} cy={135 - Math.sin(t * Math.PI) * 44} r="7.5" fill="#facc15" />
              <text x="260" y="34" textAnchor="middle" fill="#67e8f9" fontSize="12" fontWeight="700">
                Ionic Bond (NaCl): Electron transfers from Na → Cl
              </text>
              <text x="260" y="232" textAnchor="middle" fill="#94a3b8" fontSize="11">
                {t > 0.7 ? 'Opposite charges Na⁺ and Cl⁻ attract electrostatically.' : 'Drag slider right to complete electron transfer.'}
              </text>
            </>
          )}
          {mode === 'covalent' && (
            <>
              <circle cx={260} cy="135" r="52" fill="#be123c" fillOpacity="0.85" stroke="#fda4af" strokeWidth="2" />
              <text x="260" y="140" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="800">O</text>
              <circle cx={190 + t * 14} cy="162" r="30" fill="#1e3a8a" fillOpacity="0.85" stroke="#60a5fa" strokeWidth="2" />
              <text x={190 + t * 14} y="167" textAnchor="middle" fill="#fff" fontSize="15" fontWeight="800">H</text>
              <circle cx={330 - t * 14} cy="162" r="30" fill="#1e3a8a" fillOpacity="0.85" stroke="#60a5fa" strokeWidth="2" />
              <text x={330 - t * 14} y="167" textAnchor="middle" fill="#fff" fontSize="15" fontWeight="800">H</text>
              {/* Shared pairs */}
              <circle cx="222" cy="147" r="5" fill="#facc15" />
              <circle cx="216" cy="157" r="5" fill="#facc15" />
              <circle cx="298" cy="147" r="5" fill="#facc15" />
              <circle cx="304" cy="157" r="5" fill="#facc15" />
              <text x="260" y="34" textAnchor="middle" fill="#67e8f9" fontSize="12" fontWeight="700">Polar Covalent (H₂O): Two shared electron pairs</text>
              <text x="260" y="232" textAnchor="middle" fill="#94a3b8" fontSize="11">Oxygen attracts shared electrons slightly more strongly (bent shape).</text>
            </>
          )}
          {mode === 'double' && (
            <>
              <circle cx={210 + t * 16} cy="135" r="54" fill="#0e7490" fillOpacity="0.78" stroke="#22d3ee" strokeWidth="2" />
              <text x={188 + t * 12} y="140" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="800">O</text>
              <circle cx={310 - t * 16} cy="135" r="54" fill="#0e7490" fillOpacity="0.78" stroke="#22d3ee" strokeWidth="2" />
              <text x={332 - t * 12} y="140" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="800">O</text>
              {[120, 130, 140, 150].map((y, idx) => (
                <circle key={idx} cx={254 + (idx % 2) * 12} cy={y} r="4.8" fill="#facc15" />
              ))}
              <text x="260" y="34" textAnchor="middle" fill="#67e8f9" fontSize="12" fontWeight="700">Double Covalent (O=O): 4 shared electrons (2 pairs)</text>
              <text x="260" y="232" textAnchor="middle" fill="#94a3b8" fontSize="11">Each oxygen achieves a stable octet of 8 valence electrons.</text>
            </>
          )}
        </svg>
      </div>
      <div className="grid sm:grid-cols-2 gap-4 items-end">
        <div className="flex gap-1.5">
          {([['ionic', 'Ionic (NaCl)'], ['covalent', 'H₂O'], ['double', 'O=O']] as const).map(([m, lbl]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                mode === m ? 'bg-cyan-600 text-white border-cyan-600' : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span className="flex justify-between"><span>Bond Formation Step</span><span className="font-mono font-bold">{progress}%</span></span>
          <input type="range" min={0} max={100} value={progress} onChange={(e) => setProgress(Number(e.target.value))} className="w-full accent-cyan-500" />
        </label>
      </div>
    </div>
  );
}

export function ElectrolysisSim() {
  const [bath, setBath] = useState<'water' | 'cuso4'>('water');
  const [powerOn, setPowerOn] = useState(true);

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        <svg viewBox="0 0 520 275" className="w-full h-auto block" role="img" aria-label="Electrolysis setup diagram">
          {/* Power supply */}
          <rect x="200" y="18" width="120" height="36" rx="8" fill={powerOn ? '#065f46' : '#334155'} stroke="#94a3b8" strokeWidth="1.5" />
          <text x="260" y="40" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="700">DC SUPPLY {powerOn ? 'ON' : 'OFF'}</text>
          {/* Wires */}
          <polyline points="200,36 160,36 160,82" fill="none" stroke="#fb7185" strokeWidth="2.5" />
          <polyline points="320,36 360,36 360,82" fill="none" stroke="#38bdf8" strokeWidth="2.5" />
          {/* Beaker */}
          <rect x="100" y="102" width="320" height="140" rx="12" fill={bath === 'water' ? '#0e7490' : '#1d4ed8'} fillOpacity="0.32" stroke="#94a3b8" strokeWidth="2" />
          {/* Anode (+) & Cathode (−) */}
          <rect x="148" y="82" width="24" height="128" rx="4" fill="#e11d48" />
          <text x="160" y="76" textAnchor="middle" fill="#fda4af" fontSize="11" fontWeight="700">ANODE (+)</text>
          <rect x="348" y="82" width="24" height="128" rx="4" fill={bath === 'cuso4' && powerOn ? '#d97706' : '#0284c7'} />
          <text x="360" y="76" textAnchor="middle" fill="#7dd3fc" fontSize="11" fontWeight="700">CATHODE (−)</text>
          {/* Bubbles when power is ON */}
          {powerOn && (
            <>
              {[136, 148, 174].map((x, i) => <circle key={`a-${i}`} cx={x} cy={125 + i * 24} r="5" fill="#e2e8f0" fillOpacity="0.8" />)}
              {bath === 'water' && [338, 355, 378, 345, 370].map((x, i) => <circle key={`c-${i}`} cx={x} cy={118 + i * 16} r="5.5" fill="#67e8f9" fillOpacity="0.9" />)}
              <text x="195" y="160" fill="#fecdd3" fontSize="10.5" fontWeight="600">O₂ gas (Oxidation)</text>
              <text x="275" y="160" fill="#a5f3fc" fontSize="10.5" fontWeight="600">
                {bath === 'water' ? 'H₂ (2× vol)' : 'Cu plating'}
              </text>
            </>
          )}
          <text x="260" y="262" textAnchor="middle" fill="#94a3b8" fontSize="11">
            {bath === 'water' ? '2H₂O → 2H₂ (cathode) + O₂ (anode)' : 'Cu²⁺ + 2e⁻ → Cu(s) plated on cathode'}
          </text>
        </svg>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setBath('water')} className={`flex-1 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${bath === 'water' ? 'bg-cyan-600 text-white border-cyan-600' : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'}`}>
          Water (H₂O)
        </button>
        <button type="button" onClick={() => setBath('cuso4')} className={`flex-1 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${bath === 'cuso4' ? 'bg-cyan-600 text-white border-cyan-600' : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'}`}>
          Copper Sulfate (CuSO₄)
        </button>
        <button type="button" onClick={() => setPowerOn((p) => !p)} className={`px-4 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${powerOn ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-700 text-white border-slate-600'}`}>
          Power: {powerOn ? 'ON' : 'OFF'}
        </button>
      </div>
    </div>
  );
}
