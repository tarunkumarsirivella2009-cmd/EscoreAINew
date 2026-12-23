import { useEffect, useState } from 'react';

export function DataStructuresSim() {
  const [kind, setKind] = useState<'array' | 'stack' | 'queue' | 'tree'>('stack');
  const [items, setItems] = useState<number[]>([12, 24, 38]);

  const pushVal = () => {
    if (items.length >= 6) return;
    setItems((prev) => [...prev, (prev[prev.length - 1] ?? 10) + 9]);
  };
  const popVal = () => {
    if (items.length === 0) return;
    setItems((prev) => (kind === 'queue' ? prev.slice(1) : prev.slice(0, -1)));
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950 p-2">
        <svg viewBox="0 0 520 265" className="w-full h-auto block" role="img" aria-label="Interactive data structures visualizer">
          <text x="18" y="28" fill="#67e8f9" fontSize="12" fontWeight="700">
            {kind === 'array' ? 'Array (Contiguous Indexed Memory)' : kind === 'stack' ? 'Stack (LIFO — Last In, First Out)' : kind === 'queue' ? 'Queue (FIFO — First In, First Out)' : 'Binary Tree (Hierarchical Nodes)'}
          </text>
          {(kind === 'array' || kind === 'queue') && (
            <>
              {items.map((val, i) => (
                <g key={`${val}-${i}`}>
                  <rect x={44 + i * 74} y="106" width="66" height="58" rx="8" fill={i === 0 && kind === 'queue' ? '#0f766e' : i === items.length - 1 && kind === 'queue' ? '#1d4ed8' : '#1e293b'} stroke="#38bdf8" strokeWidth="1.8" />
                  <text x={77 + i * 74} y="141" textAnchor="middle" fill="#fff" fontSize="16" fontWeight="700">{val}</text>
                  <text x={77 + i * 74} y="182" textAnchor="middle" fill="#94a3b8" fontSize="11">[{i}]</text>
                  {kind === 'queue' && i === 0 && <text x={77 + i * 74} y="96" textAnchor="middle" fill="#2dd4bf" fontSize="10" fontWeight="700">FRONT</text>}
                  {kind === 'queue' && i === items.length - 1 && <text x={77 + i * 74} y="202" textAnchor="middle" fill="#93c5fd" fontSize="10" fontWeight="700">REAR</text>}
                </g>
              ))}
            </>
          )}
          {kind === 'stack' && (
            <>
              {items.map((val, i) => {
                const y = 212 - i * 32;
                const isTop = i === items.length - 1;
                return (
                  <g key={`${val}-${i}`}>
                    <rect x="195" y={y} width="130" height="28" rx="6" fill={isTop ? '#0e7490' : '#1e293b'} stroke={isTop ? '#67e8f9' : '#64748b'} strokeWidth="1.6" />
                    <text x="260" y={y + 18} textAnchor="middle" fill="#fff" fontSize="13" fontWeight="700">{val}</text>
                    {isTop && <text x="342" y={y + 18} fill="#fde047" fontSize="11" fontWeight="700">← TOP</text>}
                  </g>
                );
              })}
            </>
          )}
          {kind === 'tree' && (() => {
            const coords: Array<[number, number]> = [[260, 72], [160, 140], [360, 140], [110, 210], [210, 210], [310, 210]];
            const edges: Array<[number, number]> = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5]];
            return (
              <>
                {edges.map(([p, c]) => items[c] !== undefined && (
                  <line key={`${p}-${c}`} x1={coords[p][0]} y1={coords[p][1]} x2={coords[c][0]} y2={coords[c][1]} stroke="#38bdf8" strokeWidth="1.8" />
                ))}
                {items.map((val, i) => (
                  <g key={i}>
                    <circle cx={coords[i][0]} cy={coords[i][1]} r="22" fill={i === 0 ? '#0e7490' : '#1e293b'} stroke="#67e8f9" strokeWidth="2" />
                    <text x={coords[i][0]} y={coords[i][1] + 5} textAnchor="middle" fill="#fff" fontSize="13" fontWeight="700">{val}</text>
                    {i === 0 && <text x={coords[i][0]} y={coords[i][1] - 28} textAnchor="middle" fill="#fde047" fontSize="10" fontWeight="700">ROOT</text>}
                  </g>
                ))}
              </>
            );
          })()}
        </svg>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(['array', 'stack', 'queue', 'tree'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border capitalize cursor-pointer ${
                kind === k ? 'bg-cyan-600 text-white border-cyan-600' : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {k}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={pushVal} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 text-white cursor-pointer">
            {kind === 'queue' ? 'Enqueue' : 'Push / Add'}
          </button>
          <button type="button" onClick={popVal} className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer">
            {kind === 'queue' ? 'Dequeue' : 'Pop / Remove'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface SortStep { arr: number[]; a: number; b: number; sortedFrom: number; msg: string; }

function buildBubbleSteps(initial: number[]): SortStep[] {
  const arr = [...initial];
  const steps: SortStep[] = [{ arr: [...arr], a: -1, b: -1, sortedFrom: arr.length, msg: 'Initial unsorted array.' }];
  for (let i = 0; i < arr.length - 1; i++) {
    for (let j = 0; j < arr.length - i - 1; j++) {
      steps.push({ arr: [...arr], a: j, b: j + 1, sortedFrom: arr.length - i, msg: `Compare ${arr[j]} and ${arr[j + 1]}.` });
      if (arr[j] > arr[j + 1]) {
        [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
        steps.push({ arr: [...arr], a: j, b: j + 1, sortedFrom: arr.length - i, msg: `Swapped! Larger value bubbles right.` });
      }
    }
  }
  steps.push({ arr: [...arr], a: -1, b: -1, sortedFrom: 0, msg: 'Sorted ascending — all passes complete!' });
  return steps;
}

const BUBBLE_STEPS = buildBubbleSteps([42, 18, 65, 29, 54, 12]);

export function AlgorithmSortingSim() {
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    if (stepIdx >= BUBBLE_STEPS.length - 1) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setStepIdx((i) => Math.min(BUBBLE_STEPS.length - 1, i + 1)), 550);
    return () => window.clearTimeout(id);
  }, [playing, stepIdx]);

  const step = BUBBLE_STEPS[stepIdx];

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        <svg viewBox="0 0 520 265" className="w-full h-auto block" role="img" aria-label="Bubble sort guided step visualizer">
          <text x="18" y="28" fill="#67e8f9" fontSize="12" fontWeight="700">Guided Bubble Sort Trace — Step {stepIdx + 1} / {BUBBLE_STEPS.length}</text>
          <text x="18" y="47" fill="#cbd5e1" fontSize="11">{step.msg}</text>
          {step.arr.map((v, i) => {
            const h = v * 2.3;
            const isActive = i === step.a || i === step.b;
            const isSorted = i >= step.sortedFrom;
            return (
              <g key={i}>
                <rect x={65 + i * 66} y={222 - h} width="48" height={h} rx="6" fill={isSorted ? '#10b981' : isActive ? '#f59e0b' : '#0284c7'} />
                <text x={89 + i * 66} y={242} textAnchor="middle" fill="#cbd5e1" fontSize="12" fontWeight="700">{v}</text>
              </g>
            );
          })}
          <text x="18" y="258" fill="#94a3b8" fontSize="9.5">Guided deterministic simulation (does not execute arbitrary code)</text>
        </svg>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setPlaying((p) => !p)} className="px-4 py-2 text-xs font-semibold rounded-lg bg-cyan-600 text-white cursor-pointer">
          {playing ? 'Pause' : 'Play'}
        </button>
        <button type="button" onClick={() => { setPlaying(false); setStepIdx((i) => Math.max(0, i - 1)); }} className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer">
          Prev
        </button>
        <button type="button" onClick={() => { setPlaying(false); setStepIdx((i) => Math.min(BUBBLE_STEPS.length - 1, i + 1)); }} className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer">
          Next Step
        </button>
        <button type="button" onClick={() => { setPlaying(false); setStepIdx(0); }} className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer">
          Reset
        </button>
      </div>
    </div>
  );
}

export function OsProcessMemorySim() {
  const [view, setView] = useState<'states' | 'memory'>('states');
  const [activeState, setActiveState] = useState<'New' | 'Ready' | 'Running' | 'Waiting' | 'Terminated'>('Running');
  const stateDesc: Record<typeof activeState, string> = {
    New: 'Program is loaded into memory and PCB is created.',
    Ready: 'Process waits in CPU scheduler queue for a time slice.',
    Running: 'CPU is actively executing the process instructions.',
    Waiting: 'Blocked waiting for disk/network I/O or an event.',
    Terminated: 'Execution finished; OS reclaims all allocated memory.',
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
        {view === 'states' ? (
          <svg viewBox="0 0 520 265" className="w-full h-auto block" role="img" aria-label="Operating system 5-state process diagram">
            <text x="18" y="28" fill="#67e8f9" fontSize="12" fontWeight="700">Process Lifecycle — Click a state below to inspect</text>
            {[
              { name: 'New', x: 30, y: 92 },
              { name: 'Ready', x: 135, y: 92 },
              { name: 'Running', x: 250, y: 92 },
              { name: 'Terminated', x: 382, y: 92 },
              { name: 'Waiting', x: 250, y: 182 },
            ].map((st) => {
              const sel = activeState === st.name;
              return (
                <g key={st.name} className="cursor-pointer" onClick={() => setActiveState(st.name as typeof activeState)}>
                  <rect x={st.x} y={st.y} width={st.name === 'Terminated' ? 108 : 88} height="44" rx="10" fill={sel ? '#0e7490' : '#1e293b'} stroke={sel ? '#67e8f9' : '#64748b'} strokeWidth={sel ? '2.5' : '1.5'} />
                  <text x={st.x + (st.name === 'Terminated' ? 54 : 44)} y={st.y + 27} textAnchor="middle" fill="#fff" fontSize="12" fontWeight="700">{st.name}</text>
                </g>
              );
            })}
            <line x1="118" y1="114" x2="135" y2="114" stroke="#94a3b8" strokeWidth="2" />
            <line x1="223" y1="114" x2="250" y2="114" stroke="#4ade80" strokeWidth="2" />
            <line x1="338" y1="114" x2="382" y2="114" stroke="#94a3b8" strokeWidth="2" />
            <line x1="294" y1="136" x2="294" y2="182" stroke="#f59e0b" strokeWidth="2" />
            <polyline points="250,204 179,204 179,136" fill="none" stroke="#38bdf8" strokeWidth="2" />
            <text x="18" y="250" fill="#fde047" fontSize="11">{activeState}: {stateDesc[activeState]}</text>
          </svg>
        ) : (
          <svg viewBox="0 0 520 265" className="w-full h-auto block" role="img" aria-label="Operating system memory layout diagram">
            <text x="18" y="28" fill="#67e8f9" fontSize="12" fontWeight="700">Process Virtual Memory Layout</text>
            {[
              { label: 'STACK (grows ↓)', y: 46, h: 48, color: '#0e7490', note: 'Function calls & local variables' },
              { label: 'Free Space', y: 94, h: 32, color: '#0f172a', note: 'Shared growth buffer' },
              { label: 'HEAP (grows ↑)', y: 126, h: 46, color: '#4338ca', note: 'Dynamic allocations (new / malloc)' },
              { label: 'DATA / BSS', y: 172, h: 36, color: '#0f766e', note: 'Global & static variables' },
              { label: 'TEXT / CODE', y: 208, h: 40, color: '#1e293b', note: 'Read-only compiled instructions' },
            ].map((seg) => (
              <g key={seg.label}>
                <rect x="65" y={seg.y} width="190" height={seg.h} fill={seg.color} stroke="#64748b" strokeWidth="1.2" />
                <text x="160" y={seg.y + seg.h / 2 + 4} textAnchor="middle" fill="#fff" fontSize="11" fontWeight="700">{seg.label}</text>
                <text x="275" y={seg.y + seg.h / 2 + 4} fill="#cbd5e1" fontSize="11">{seg.note}</text>
              </g>
            ))}
          </svg>
        )}
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={() => setView('states')} className={`flex-1 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${view === 'states' ? 'bg-cyan-600 text-white border-cyan-600' : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'}`}>
          Process States
        </button>
        <button type="button" onClick={() => setView('memory')} className={`flex-1 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${view === 'memory' ? 'bg-cyan-600 text-white border-cyan-600' : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'}`}>
          Memory Layout
        </button>
      </div>
    </div>
  );
}
