import { useState } from 'react';

const HEART_PARTS: Record<string, { label: string; role: string; side: 'right' | 'left' }> = {
  ra: { label: 'Right Atrium (RA)', role: 'Receives oxygen-poor blood returning from the body via the vena cava.', side: 'right' },
  rv: { label: 'Right Ventricle (RV)', role: 'Pumps oxygen-poor blood to the lungs through the pulmonary artery.', side: 'right' },
  la: { label: 'Left Atrium (LA)', role: 'Receives fresh oxygen-rich blood returning from the lungs via pulmonary veins.', side: 'left' },
  lv: { label: 'Left Ventricle (LV)', role: 'Thickest chamber — pumps oxygen-rich blood through the aorta to the whole body.', side: 'left' },
  aorta: { label: 'Aorta', role: 'Largest artery distributing oxygenated blood from the LV to all body organs.', side: 'left' },
};

export function HumanHeartSim() {
  const [selected, setSelected] = useState<string>('lv');
  const [flow, setFlow] = useState<'all' | 'deox' | 'ox'>('all');
  const showDeox = flow !== 'ox';
  const showOx = flow !== 'deox';

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        <svg viewBox="0 0 520 290" className="w-full h-auto block" role="img" aria-label="Interactive human heart anatomy diagram">
          <text x="18" y="28" fill="#67e8f9" fontSize="12" fontWeight="700">Click any chamber or vessel to inspect</text>
          {/* Aorta arch */}
          <path d="M275,90 C275,40 355,36 365,86" fill="none" stroke={showOx ? '#ef4444' : '#334155'} strokeWidth="18" strokeLinecap="round" className="cursor-pointer" onClick={() => setSelected('aorta')} />
          <text x="366" y="54" fill="#fca5a5" fontSize="10.5" fontWeight="700">Aorta</text>
          {/* Chambers */}
          <rect x="150" y="92" width="98" height="62" rx="18" fill={showDeox ? '#1d4ed8' : '#1e293b'} stroke={selected === 'ra' ? '#fde047' : '#93c5fd'} strokeWidth={selected === 'ra' ? 3 : 1.5} className="cursor-pointer" onClick={() => setSelected('ra')} />
          <text x="199" y="128" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="800" className="pointer-events-none">RA</text>

          <rect x="150" y="162" width="98" height="84" rx="22" fill={showDeox ? '#1e40af' : '#1e293b'} stroke={selected === 'rv' ? '#fde047' : '#93c5fd'} strokeWidth={selected === 'rv' ? 3 : 1.5} className="cursor-pointer" onClick={() => setSelected('rv')} />
          <text x="199" y="208" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="800" className="pointer-events-none">RV</text>

          <rect x="268" y="92" width="98" height="62" rx="18" fill={showOx ? '#dc2626' : '#1e293b'} stroke={selected === 'la' ? '#fde047' : '#fca5a5'} strokeWidth={selected === 'la' ? 3 : 1.5} className="cursor-pointer" onClick={() => setSelected('la')} />
          <text x="317" y="128" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="800" className="pointer-events-none">LA</text>

          <rect x="268" y="162" width="98" height="84" rx="22" fill={showOx ? '#b91c1c' : '#1e293b'} stroke={selected === 'lv' ? '#fde047' : '#fca5a5'} strokeWidth={selected === 'lv' ? 3 : 1.5} className="cursor-pointer" onClick={() => setSelected('lv')} />
          <text x="317" y="208" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="800" className="pointer-events-none">LV</text>

          {/* Septum */}
          <line x1="258" y1="90" x2="258" y2="246" stroke="#cbd5e1" strokeWidth="4" />
          <text x="95" y="128" textAnchor="middle" fill="#93c5fd" fontSize="10.5" fontWeight="600">Deoxygenated →</text>
          <text x="424" y="208" textAnchor="middle" fill="#fca5a5" fontSize="10.5" fontWeight="600">← Oxygenated</text>
          <text x="260" y="274" textAnchor="middle" fill="#94a3b8" fontSize="10.5">Interventricular septum separates oxygen-poor & oxygen-rich blood</text>
        </svg>
      </div>
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <div className="flex gap-1.5">
          {([['all', 'Full Cycle'], ['deox', 'Oxygen-Poor (Right)'], ['ox', 'Oxygen-Rich (Left)']] as const).map(([f, lbl]) => (
            <button key={f} type="button" onClick={() => setFlow(f)} className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${flow === f ? 'bg-cyan-600 text-white border-cyan-600' : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'}`}>
              {lbl}
            </button>
          ))}
        </div>
      </div>
      <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-800/70 text-xs">
        <p className="font-bold text-slate-900 dark:text-white">{HEART_PARTS[selected].label}</p>
        <p className="text-slate-600 dark:text-slate-300 mt-0.5">{HEART_PARTS[selected].role}</p>
      </div>
    </div>
  );
}

export function PhotosynthesisSim() {
  const [sunlight, setSunlight] = useState(75);
  const [co2, setCo2] = useState(65);
  const rate = Math.round(Math.min(sunlight, co2) * 0.92 + Math.max(sunlight, co2) * 0.08);
  const limiting = sunlight < co2 ? 'Sunlight' : co2 < sunlight ? 'CO₂' : 'Balanced';

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        <svg viewBox="0 0 520 270" className="w-full h-auto block" role="img" aria-label="Chloroplast photosynthesis diagram">
          {/* Chloroplast outer */}
          <ellipse cx="265" cy="142" rx="195" ry="96" fill="#064e3b" fillOpacity="0.65" stroke="#34d399" strokeWidth="2.5" />
          {/* Thylakoid stack */}
          {[112, 130, 148, 166].map((y) => (
            <rect key={y} x="135" y={y} width="78" height="12" rx="6" fill="#10b981" fillOpacity={0.35 + (sunlight / 100) * 0.65} />
          ))}
          <text x="174" y="196" textAnchor="middle" fill="#a7f3d0" fontSize="10.5" fontWeight="700">Thylakoids (Light Rxn)</text>
          {/* Calvin Cycle */}
          <circle cx="345" cy="142" r="44" fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="8 5" />
          <text x="345" y="139" textAnchor="middle" fill="#bae6fd" fontSize="11" fontWeight="700">Calvin</text>
          <text x="345" y="153" textAnchor="middle" fill="#bae6fd" fontSize="11" fontWeight="700">Cycle</text>
          {/* Inputs / Outputs */}
          <text x="20" y="70" fill="#fde047" fontSize="11" fontWeight="700">☀ Light ({sunlight}%)</text>
          <line x1="100" y1="74" x2="152" y2="112" stroke="#facc15" strokeWidth="2.5" strokeOpacity={0.3 + sunlight / 150} />
          <text x="20" y="156" fill="#7dd3fc" fontSize="11" fontWeight="700">H₂O in</text>
          <text x="148" y="34" fill="#67e8f9" fontSize="11" fontWeight="700">O₂ out ↑</text>
          <text x="320" y="34" fill="#cbd5e1" fontSize="11" fontWeight="700">CO₂ in ({co2}%)</text>
          <text x="220" y="132" fill="#fde047" fontSize="9.5" fontWeight="700">ATP + NADPH →</text>
          <text x="415" y="242" textAnchor="end" fill="#4ade80" fontSize="11.5" fontWeight="700">
            Glucose output: {rate}% (Limiting: {limiting})
          </text>
          <text x="20" y="256" fill="#94a3b8" fontSize="10.5">6CO₂ + 6H₂O + Light → C₆H₁₂O₆ + 6O₂</text>
        </svg>
      </div>
      <div className="grid sm:grid-cols-2 gap-4 text-xs">
        <label className="space-y-1 font-medium text-slate-700 dark:text-slate-300">
          <span className="flex justify-between"><span>Sunlight Intensity</span><span className="font-mono font-bold">{sunlight}%</span></span>
          <input type="range" min={10} max={100} value={sunlight} onChange={(e) => setSunlight(Number(e.target.value))} className="w-full accent-amber-400" />
        </label>
        <label className="space-y-1 font-medium text-slate-700 dark:text-slate-300">
          <span className="flex justify-between"><span>CO₂ Concentration</span><span className="font-mono font-bold">{co2}%</span></span>
          <input type="range" min={10} max={100} value={co2} onChange={(e) => setCo2(Number(e.target.value))} className="w-full accent-cyan-500" />
        </label>
      </div>
    </div>
  );
}

const ORGANELLES = [
  { id: 'nucleus', label: 'Nucleus', role: 'Stores DNA instructions and coordinates cell growth and division.', cx: 260, cy: 138, rx: 46, ry: 40, color: '#6366f1', plantOnly: false },
  { id: 'mito', label: 'Mitochondria', role: 'Powerhouse generating usable cellular energy (ATP) via respiration.', cx: 165, cy: 185, rx: 32, ry: 16, color: '#f97316', plantOnly: false },
  { id: 'golgi', label: 'Golgi Apparatus', role: 'Packages and ships proteins to destinations inside or outside the cell.', cx: 345, cy: 175, rx: 28, ry: 16, color: '#eab308', plantOnly: false },
  { id: 'chloroplast', label: 'Chloroplast', role: 'Plant-only organelle capturing sunlight to synthesize glucose.', cx: 155, cy: 102, rx: 30, ry: 16, color: '#10b981', plantOnly: true },
  { id: 'vacuole', label: 'Central Vacuole', role: 'Large plant fluid sac maintaining cell turgor pressure and storing water.', cx: 356, cy: 106, rx: 38, ry: 26, color: '#06b6d4', plantOnly: true },
];

export function CellStructureSim() {
  const [cellType, setCellType] = useState<'plant' | 'animal'>('plant');
  const [selected, setSelected] = useState('nucleus');
  const visible = ORGANELLES.filter((o) => cellType === 'plant' || !o.plantOnly);
  const current = visible.find((o) => o.id === selected) ?? visible[0];

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        <svg viewBox="0 0 520 275" className="w-full h-auto block" role="img" aria-label={`${cellType} cell structure diagram`}>
          <text x="18" y="26" fill="#67e8f9" fontSize="12" fontWeight="700">
            {cellType === 'plant' ? 'Plant Cell (Rigid Cell Wall + Chloroplasts)' : 'Animal Cell (Flexible Plasma Membrane)'}
          </text>
          {cellType === 'plant' ? (
            <>
              <rect x="85" y="48" width="350" height="196" rx="28" fill="#064e3b" fillOpacity="0.35" stroke="#34d399" strokeWidth="6" />
              <rect x="97" y="60" width="326" height="172" rx="20" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
            </>
          ) : (
            <ellipse cx="260" cy="146" rx="176" ry="96" fill="#0f172a" stroke="#38bdf8" strokeWidth="3.5" />
          )}
          {visible.map((o) => (
            <g key={o.id} className="cursor-pointer" onClick={() => setSelected(o.id)}>
              <ellipse cx={o.cx} cy={o.cy} rx={o.rx} ry={o.ry} fill={o.color} fillOpacity="0.82" stroke={current.id === o.id ? '#fde047' : '#ffffff'} strokeWidth={current.id === o.id ? 3 : 1} />
              <text x={o.cx} y={o.cy + 4} textAnchor="middle" fill="#fff" fontSize="9.5" fontWeight="700" className="pointer-events-none">{o.label.split(' ')[0]}</text>
            </g>
          ))}
          <text x="260" y="262" textAnchor="middle" fill="#94a3b8" fontSize="10.5">Click any organelle inside the cell to inspect its role</text>
        </svg>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={() => setCellType('plant')} className={`flex-1 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${cellType === 'plant' ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'}`}>
          Plant Cell
        </button>
        <button type="button" onClick={() => setCellType('animal')} className={`flex-1 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${cellType === 'animal' ? 'bg-cyan-600 text-white border-cyan-600' : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'}`}>
          Animal Cell
        </button>
      </div>
      <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-800/70 text-xs">
        <p className="font-bold text-slate-900 dark:text-white">{current.label}</p>
        <p className="text-slate-600 dark:text-slate-300 mt-0.5">{current.role}</p>
      </div>
    </div>
  );
}
