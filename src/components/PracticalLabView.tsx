import { useMemo, useState } from 'react';
import { Beaker, CheckCircle2, Code2, Play, RotateCcw, Sigma, Zap } from 'lucide-react';
import type { DashboardPayload, LabCategory } from '../types/escore.ts';
import { api } from '../lib/api.ts';
import { t, type AppLanguage } from '../lib/i18n.ts';
import { formatShortDate } from '../lib/constants.ts';

interface PracticalLabViewProps {
  data: DashboardPayload;
  lang: AppLanguage;
  bilingual: boolean;
  initialLabId?: string | null;
  onDataChanged: () => Promise<void>;
  onStartMasteryTest: (subject: string, topicId: string) => void;
}

type LabId =
  | 'math-slope-diff'
  | 'math-area-curve'
  | 'math-functions'
  | 'math-probability'
  | 'physics-ohms-law'
  | 'physics-circuits'
  | 'physics-projectile'
  | 'prog-loop-array';

interface LabMeta {
  id: LabId;
  title: string;
  category: LabCategory;
  topicId: string;
  subject: string;
  objective: string;
  prerequisites: string[];
  explanation: string;
  predictionPrompt: string;
  predictionUnit: string;
  observations: string[];
  masteryQuestion: string;
  masteryOptions: Array<{ id: string; label: string }>;
  masteryCorrect: string;
  masteryExplain: string;
}

const LABS: LabMeta[] = [
  {
    id: 'math-slope-diff',
    title: 'Slope & Differentiation Lab',
    category: 'mathematics',
    topicId: 'int-diff',
    subject: 'Engineering Mathematics',
    objective: 'Visualize how the derivative f′(x) equals the instantaneous slope of the tangent line on f(x) = ax² + bx + c.',
    prerequisites: ['Linear Equations', 'Quadratic Functions'],
    explanation: 'Adjust a, b, c, and the point x₀. Notice how the tangent line tilts according to f′(x₀) = 2ax₀ + b while constant c only shifts the graph vertically.',
    predictionPrompt: 'Before running the simulation, predict the tangent slope f′(x₀) at your chosen x₀:',
    predictionUnit: 'slope',
    observations: [
      'Moving c up or down shifts the parabola vertically without changing the slope.',
      'Where the curve flattens at its vertex, the tangent slope becomes exactly 0.',
      'Larger |a| makes the slope change faster as x₀ moves away from the vertex.',
    ],
    masteryQuestion: 'For f(x) = 2x² + 3x + 5, what is the slope at x = 1?',
    masteryOptions: [
      { id: 'a', label: '7' },
      { id: 'b', label: '10' },
      { id: 'c', label: '12' },
    ],
    masteryCorrect: 'a',
    masteryExplain: 'f′(x) = 4x + 3. At x = 1, f′(1) = 4(1) + 3 = 7. The constant 5 differentiates to 0.',
  },
  {
    id: 'math-area-curve',
    title: 'Area Under a Curve Lab',
    category: 'mathematics',
    topicId: 'btech-integration',
    subject: 'Engineering Mathematics',
    objective: 'Compare Riemann sum rectangles with the exact definite integral ∫₀^b (ax² + c) dx.',
    prerequisites: ['Differentiation & Chain Rule', 'Summation Basics'],
    explanation: 'Increase the number of rectangles n to watch the Riemann approximation converge toward the exact integral value.',
    predictionPrompt: 'Predict the exact definite integral area ∫₀^upper (ax² + b) dx:',
    predictionUnit: 'units²',
    observations: [
      'With fewer rectangles, leftover gaps create larger approximation error.',
      'Increasing n shrinks Δx and brings the midpoint sum close to the exact integral.',
      'Exact power rule integration yields (a · upper³ / 3) + (b · upper).',
    ],
    masteryQuestion: 'What is the exact value of ∫₀² 3x² dx?',
    masteryOptions: [
      { id: 'a', label: '6' },
      { id: 'b', label: '8' },
      { id: 'c', label: '12' },
    ],
    masteryCorrect: 'b',
    masteryExplain: 'Antiderivative is x³. Evaluating from 0 to 2 gives 2³ − 0³ = 8.',
  },
  {
    id: 'math-functions',
    title: 'Functions & Quadratic Graphs Lab',
    category: 'mathematics',
    topicId: 'c10-quadratics',
    subject: 'Mathematics',
    objective: 'Explore how coefficients a, b, and c shape a parabola and control its discriminant Δ = b² − 4ac.',
    prerequisites: ['Linear Equations'],
    explanation: 'The discriminant Δ determines whether the curve crosses the x-axis twice (Δ > 0), touches once (Δ = 0), or stays completely above/below (Δ < 0).',
    predictionPrompt: 'Predict the discriminant Δ = b² − 4ac for your current parabola:',
    predictionUnit: 'Δ',
    observations: [
      'Flipping the sign of a changes the parabola from opening upward to downward.',
      'When Δ = 0, the vertex rests directly on the x-axis.',
    ],
    masteryQuestion: 'If Δ = −4 for a quadratic equation, how many real roots does it have?',
    masteryOptions: [
      { id: 'a', label: '2 real roots' },
      { id: 'b', label: '1 repeated root' },
      { id: 'c', label: '0 real roots' },
    ],
    masteryCorrect: 'c',
    masteryExplain: 'A negative discriminant has no real square root, so the parabola does not cross the x-axis.',
  },
  {
    id: 'math-probability',
    title: 'Probability Experiment Lab',
    category: 'mathematics',
    topicId: 'c10-stats',
    subject: 'Mathematics',
    objective: 'Compare theoretical expected heads E[X] = n × p against simulated random coin tosses.',
    prerequisites: ['Fractions & Percentages'],
    explanation: 'Set the probability of heads and number of trials, predict expected heads, and run deterministic-seeded or live coin flips.',
    predictionPrompt: 'Predict the expected number of heads (n × p):',
    predictionUnit: 'heads',
    observations: [
      'Expected value equals n × p regardless of single-trial randomness.',
      'With larger trial counts, empirical percentages usually cluster nearer to the theoretical probability.',
    ],
    masteryQuestion: 'If a fair coin (p = 0.5) is flipped 40 times, what is the expected number of heads?',
    masteryOptions: [
      { id: 'a', label: '10' },
      { id: 'b', label: '20' },
      { id: 'c', label: '30' },
    ],
    masteryCorrect: 'b',
    masteryExplain: 'E[X] = 40 × 0.5 = 20 heads.',
  },
  {
    id: 'physics-ohms-law',
    title: "Ohm's Law Circuit Lab",
    category: 'physics',
    topicId: 'c10-electricity',
    subject: 'Science',
    objective: 'Predict and verify electric current I = V / R and power P = V × I in a closed DC circuit.',
    prerequisites: ['Linear Equations', 'Ratios'],
    explanation: 'Adjust battery voltage (V) and load resistance (R). Predict the current in Amperes before running the virtual ammeter.',
    predictionPrompt: 'Predict the current I (in Amperes) flowing through the circuit:',
    predictionUnit: 'A',
    observations: [
      'Doubling voltage at fixed resistance doubles the current.',
      'Doubling resistance at fixed voltage cuts the current in half.',
      'Electrical power increases rapidly with voltage because P = V² / R.',
    ],
    masteryQuestion: 'With a 24V source and an 8Ω resistor, what is the current I?',
    masteryOptions: [
      { id: 'a', label: '2 A' },
      { id: 'b', label: '3 A' },
      { id: 'c', label: '16 A' },
    ],
    masteryCorrect: 'b',
    masteryExplain: 'I = V / R = 24 / 8 = 3 A.',
  },
  {
    id: 'physics-circuits',
    title: 'Series & Parallel Circuits Lab',
    category: 'physics',
    topicId: 'c10-electricity',
    subject: 'Science',
    objective: 'Compare equivalent resistance R_eq and total current for series vs. parallel resistor networks.',
    prerequisites: ["Ohm's Law", 'Fractions'],
    explanation: 'Toggle between Series and Parallel wiring for R₁ and R₂ and predict the combined equivalent resistance.',
    predictionPrompt: 'Predict the equivalent resistance R_eq (in Ω):',
    predictionUnit: 'Ω',
    observations: [
      'In series, R_eq is always larger than either resistor alone.',
      'In parallel, R_eq is always smaller than the smallest resistor.',
    ],
    masteryQuestion: 'Two 6Ω resistors in parallel have an equivalent resistance of:',
    masteryOptions: [
      { id: 'a', label: '12 Ω' },
      { id: 'b', label: '6 Ω' },
      { id: 'c', label: '3 Ω' },
    ],
    masteryCorrect: 'c',
    masteryExplain: '(6 × 6) / (6 + 6) = 36 / 12 = 3 Ω.',
  },
  {
    id: 'physics-projectile',
    title: 'Projectile Motion Lab',
    category: 'physics',
    topicId: 'c10-trig',
    subject: 'Mathematics',
    objective: 'Observe how launch speed v and angle θ shape horizontal range R = v² sin(2θ) / g.',
    prerequisites: ['Trigonometry Ratios'],
    explanation: 'Adjust speed and launch angle to inspect the parabolic trajectory arc, maximum height, and flight time.',
    predictionPrompt: 'Predict the horizontal range R (in meters):',
    predictionUnit: 'm',
    observations: [
      'Maximum range occurs at 45° for flat ground launch.',
      'Complementary angles (e.g., 30° and 60°) land at the same distance.',
    ],
    masteryQuestion: 'Ignoring air resistance, which launch angle gives the maximum horizontal range?',
    masteryOptions: [
      { id: 'a', label: '30°' },
      { id: 'b', label: '45°' },
      { id: 'c', label: '60°' },
    ],
    masteryCorrect: 'b',
    masteryExplain: 'sin(2θ) peaks at 1 when 2θ = 90°, which means θ = 45°.',
  },
  {
    id: 'prog-loop-array',
    title: 'Loops & Arrays Step Lab',
    category: 'programming',
    topicId: 'btech-dsa',
    subject: 'Data Structures',
    objective: 'Trace an array traversal loop step-by-step and watch conditional accumulation update the total variable.',
    prerequisites: ['Variables', 'Conditions'],
    explanation: 'This guided simulation walks through each index i of an array and adds values strictly greater than the threshold.',
    predictionPrompt: 'Predict the final sum of array elements strictly greater than the threshold:',
    predictionUnit: 'sum',
    observations: [
      'Loop index i starts at 0 and stops before array.length.',
      'Elements equal to the threshold do NOT pass the strict > condition.',
    ],
    masteryQuestion: 'In [5, 10, 3, 12], what is the sum of values strictly greater than 5?',
    masteryOptions: [
      { id: 'a', label: '22' },
      { id: 'b', label: '27' },
      { id: 'c', label: '30' },
    ],
    masteryCorrect: 'a',
    masteryExplain: 'Only 10 and 12 are strictly greater than 5, so 10 + 12 = 22.',
  },
];

export function PracticalLabView({
  data,
  lang,
  bilingual,
  initialLabId,
  onDataChanged,
  onStartMasteryTest,
}: PracticalLabViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | LabCategory>('all');
  const [activeLabId, setActiveLabId] = useState<LabId>(() => {
    const match = LABS.find((l) => l.id === initialLabId);
    return match ? match.id : 'math-slope-diff';
  });

  // Parameters
  const [slopeA, setSlopeA] = useState(1);
  const [slopeB, setSlopeB] = useState(2);
  const [slopeC, setSlopeC] = useState(1);
  const [slopeX0, setSlopeX0] = useState(2);

  const [areaA, setAreaA] = useState(3);
  const [areaB, setAreaB] = useState(0);
  const [areaUpper, setAreaUpper] = useState(2);
  const [areaN, setAreaN] = useState(8);

  const [funcA, setFuncA] = useState(1);
  const [funcB, setFuncB] = useState(-5);
  const [funcC, setFuncC] = useState(6);

  const [probP, setProbP] = useState(50);
  const [probTrials, setProbTrials] = useState(20);
  const [observedHeads, setObservedHeads] = useState(10);

  const [voltage, setVoltage] = useState(12);
  const [resistance, setResistance] = useState(4);

  const [r1, setR1] = useState(6);
  const [r2, setR2] = useState(6);
  const [connection, setConnection] = useState<'series' | 'parallel'>('parallel');

  const [projSpeed, setProjSpeed] = useState(20);
  const [projAngle, setProjAngle] = useState(45);

  const [loopValues, setLoopValues] = useState('4, 12, 7, 15, 3, 9');
  const [loopThreshold, setLoopThreshold] = useState(6);
  const [loopStep, setLoopStep] = useState(-1);

  // Prediction & workflow state
  const [predictionInput, setPredictionInput] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [evalResult, setEvalResult] = useState<{
    actualValue: number;
    actualUnit: string;
    actualLabel: string;
    predictionErrorPercent: number | null;
    predictionAccuracyLabel: string;
    comparisonExplanation: string;
    streakRecorded: boolean;
  } | null>(null);
  const [masteryAnswer, setMasteryAnswer] = useState('');
  const [masteryChecked, setMasteryChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const activeLab = LABS.find((l) => l.id === activeLabId) ?? LABS[0];
  const filteredLabs = categoryFilter === 'all' ? LABS : LABS.filter((l) => l.category === categoryFilter);

  const parsedArray = useMemo(
    () =>
      loopValues
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n))
        .slice(0, 10),
    [loopValues],
  );

  const resetRun = () => {
    setRevealed(false);
    setEvalResult(null);
    setMasteryChecked(false);
    setMasteryAnswer('');
    setLoopStep(-1);
  };

  const switchLab = (id: LabId) => {
    setActiveLabId(id);
    setPredictionInput('');
    resetRun();
  };

  const buildCurrentParams = (): Record<string, number | string> => {
    switch (activeLabId) {
      case 'math-slope-diff':
        return { a: slopeA, b: slopeB, c: slopeC, x0: slopeX0 };
      case 'math-area-curve':
        return { a: areaA, b: areaB, upper: areaUpper, intervals: areaN };
      case 'math-functions':
        return { a: funcA, b: funcB, c: funcC };
      case 'math-probability': {
        return { headsProbPercent: probP, trials: probTrials, observedHeads };
      }
      case 'physics-ohms-law':
        return { voltage, resistance };
      case 'physics-circuits':
        return { voltage, r1, r2, connection };
      case 'physics-projectile':
        return { speed: projSpeed, angleDeg: projAngle };
      case 'prog-loop-array':
        return { values: parsedArray.join(', '), threshold: loopThreshold };
    }
  };

  const runSimulation = async (overrideMasteryPassed?: boolean) => {
    setSubmitting(true);
    try {
      const predNum = predictionInput.trim() === '' ? null : Number(predictionInput);
      const params = buildCurrentParams();
      if (activeLabId === 'math-probability' && overrideMasteryPassed === undefined) {
        let heads = 0;
        for (let i = 0; i < probTrials; i++) {
          if (Math.random() * 100 < probP) heads += 1;
        }
        setObservedHeads(heads);
        params.observedHeads = heads;
      }
      const res = await api.submitLab({
        studentId: data.student.id,
        labId: activeLabId,
        labTitle: activeLab.title,
        topicId: activeLab.topicId,
        parameters: params,
        predictedValue: predNum !== null && Number.isFinite(predNum) ? predNum : null,
        masteryCheckPassed: Boolean(overrideMasteryPassed),
      });
      setEvalResult({
        actualValue: res.evaluation.actualValue,
        actualUnit: res.evaluation.actualUnit,
        actualLabel: res.evaluation.actualLabel,
        predictionErrorPercent: res.evaluation.predictionErrorPercent,
        predictionAccuracyLabel: res.evaluation.predictionAccuracyLabel,
        comparisonExplanation: res.evaluation.comparisonExplanation,
        streakRecorded: res.streakRecorded,
      });
      setRevealed(true);
      await onDataChanged();
    } finally {
      setSubmitting(false);
    }
  };

  // Visual helpers
  const renderVisualization = () => {
    if (activeLabId === 'math-slope-diff') {
      const w = 440;
      const h = 230;
      const xMin = -4;
      const xMax = 4;
      const f = (x: number) => slopeA * x * x + slopeB * x + slopeC;
      const y0 = f(slopeX0);
      const m = 2 * slopeA * slopeX0 + slopeB;
      const yVals: number[] = [];
      for (let i = -40; i <= 40; i++) yVals.push(f(i / 10));
      const yMin = Math.min(-2, ...yVals);
      const yMax = Math.max(8, ...yVals);
      const mapX = (x: number) => ((x - xMin) / (xMax - xMin)) * (w - 48) + 24;
      const mapY = (y: number) => h - 22 - ((y - yMin) / Math.max(1, yMax - yMin)) * (h - 44);
      const pathD = Array.from({ length: 81 }, (_, idx) => {
        const x = xMin + (idx / 80) * (xMax - xMin);
        return `${idx === 0 ? 'M' : 'L'} ${mapX(x).toFixed(1)} ${mapY(f(x)).toFixed(1)}`;
      }).join(' ');
      const tx1 = slopeX0 - 1.4;
      const tx2 = slopeX0 + 1.4;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-56 rounded-xl bg-slate-950 border border-slate-800">
          <line x1={mapX(0)} y1="16" x2={mapX(0)} y2={h - 16} stroke="#334155" strokeWidth="1" />
          <line x1="20" y1={mapY(0)} x2={w - 20} y2={mapY(0)} stroke="#334155" strokeWidth="1" />
          <path d={pathD} fill="none" stroke="#60A5FA" strokeWidth="2.5" />
          {revealed && (
            <>
              <line
                x1={mapX(tx1)}
                y1={mapY(y0 + m * (tx1 - slopeX0))}
                x2={mapX(tx2)}
                y2={mapY(y0 + m * (tx2 - slopeX0))}
                stroke="#22D3EE"
                strokeWidth="2.5"
                strokeDasharray="6 3"
              />
              <text x={mapX(slopeX0) + 10} y={Math.max(24, mapY(y0) - 10)} fill="#22D3EE" fontSize="11" fontFamily="IBM Plex Mono">
                slope = {m.toFixed(2)}
              </text>
            </>
          )}
          <circle cx={mapX(slopeX0)} cy={mapY(y0)} r="6" fill="#8B5CF6" stroke="#FFFFFF" strokeWidth="2" />
          <text x="14" y="20" fill="#94A3B8" fontSize="11" fontFamily="IBM Plex Mono">
            f(x) = {slopeA}x² + {slopeB}x + {slopeC} · x₀ = {slopeX0}
          </text>
        </svg>
      );
    }

    if (activeLabId === 'math-area-curve') {
      const w = 440;
      const h = 230;
      const f = (x: number) => areaA * x * x + areaB;
      const yMax = Math.max(4, f(areaUpper) * 1.15);
      const mapX = (x: number) => 36 + (x / Math.max(0.5, areaUpper)) * (w - 60);
      const mapY = (y: number) => h - 28 - (y / yMax) * (h - 52);
      const dx = areaUpper / areaN;
      const curveD = Array.from({ length: 61 }, (_, i) => {
        const x = (i / 60) * areaUpper;
        return `${i === 0 ? 'M' : 'L'} ${mapX(x).toFixed(1)} ${mapY(f(x)).toFixed(1)}`;
      }).join(' ');
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-56 rounded-xl bg-slate-950 border border-slate-800">
          <line x1="36" y1={mapY(0)} x2={w - 20} y2={mapY(0)} stroke="#475569" strokeWidth="1.2" />
          <line x1="36" y1="20" x2="36" y2={mapY(0)} stroke="#475569" strokeWidth="1.2" />
          {revealed &&
            Array.from({ length: areaN }, (_, i) => {
              const xm = (i + 0.5) * dx;
              const yVal = Math.max(0, f(xm));
              return (
                <rect
                  key={i}
                  x={mapX(i * dx)}
                  y={mapY(yVal)}
                  width={Math.max(1, mapX((i + 1) * dx) - mapX(i * dx) - 1)}
                  height={Math.max(0, mapY(0) - mapY(yVal))}
                  fill="rgba(34, 211, 238, 0.28)"
                  stroke="#22D3EE"
                  strokeWidth="0.7"
                />
              );
            })}
          <path d={curveD} fill="none" stroke="#8B5CF6" strokeWidth="2.5" />
          <text x="14" y="20" fill="#94A3B8" fontSize="11" fontFamily="IBM Plex Mono">
            ∫₀^{areaUpper} ({areaA}x² + {areaB}) dx · n = {areaN} rectangles
          </text>
        </svg>
      );
    }

    if (activeLabId === 'math-functions') {
      const w = 440;
      const h = 230;
      const f = (x: number) => funcA * x * x + funcB * x + funcC;
      const yMin = -6;
      const yMax = 12;
      const mapX = (x: number) => 24 + ((x + 3) / 9) * (w - 48);
      const mapY = (y: number) => h - 22 - ((y - yMin) / (yMax - yMin)) * (h - 44);
      const d = Array.from({ length: 81 }, (_, i) => {
        const x = -3 + (i / 80) * 9;
        return `${i === 0 ? 'M' : 'L'} ${mapX(x).toFixed(1)} ${Math.max(8, Math.min(h - 8, mapY(f(x)))).toFixed(1)}`;
      }).join(' ');
      const disc = funcB * funcB - 4 * funcA * funcC;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-56 rounded-xl bg-slate-950 border border-slate-800">
          <line x1={mapX(0)} y1="16" x2={mapX(0)} y2={h - 16} stroke="#334155" strokeWidth="1" />
          <line x1="20" y1={mapY(0)} x2={w - 20} y2={mapY(0)} stroke="#475569" strokeWidth="1.2" />
          <path d={d} fill="none" stroke="#60A5FA" strokeWidth="2.5" />
          {revealed && disc >= 0 && funcA !== 0 && (
            <>
              <circle cx={mapX((-funcB - Math.sqrt(disc)) / (2 * funcA))} cy={mapY(0)} r="5" fill="#22D3EE" />
              <circle cx={mapX((-funcB + Math.sqrt(disc)) / (2 * funcA))} cy={mapY(0)} r="5" fill="#22D3EE" />
            </>
          )}
          <text x="14" y="20" fill="#94A3B8" fontSize="11" fontFamily="IBM Plex Mono">
            y = {funcA}x² {funcB >= 0 ? `+ ${funcB}x` : `${funcB}x`} {funcC >= 0 ? `+ ${funcC}` : funcC}
          </text>
        </svg>
      );
    }

    if (activeLabId === 'math-probability') {
      const obsPct = Math.round((observedHeads / Math.max(1, probTrials)) * 100);
      return (
        <div className="p-5 rounded-xl bg-slate-950 border border-slate-800 space-y-4">
          <div className="flex justify-between text-xs font-mono text-slate-300">
            <span>Theoretical P(Heads): {probP}%</span>
            <span>{revealed ? `Observed: ${observedHeads}/${probTrials} (${obsPct}%)` : 'Run simulation to sample'}</span>
          </div>
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Theoretical</span>
                <span>{probP}%</span>
              </div>
              <div className="h-4 rounded bg-slate-800 overflow-hidden">
                <div className="h-full bg-violet-500 transition-all" style={{ width: `${probP}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Simulated Observed</span>
                <span>{revealed ? `${obsPct}%` : '—'}</span>
              </div>
              <div className="h-4 rounded bg-slate-800 overflow-hidden">
                <div className="h-full bg-cyan-400 transition-all" style={{ width: revealed ? `${obsPct}%` : '0%' }} />
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (activeLabId === 'physics-ohms-law') {
      const current = voltage / Math.max(0.5, resistance);
      return (
        <svg viewBox="0 0 440 210" className="w-full h-52 rounded-xl bg-slate-950 border border-slate-800">
          {/* Closed wire loop */}
          <rect x="65" y="45" width="310" height="120" rx="16" fill="none" stroke="#475569" strokeWidth="4" />
          {/* Battery */}
          <rect x="46" y="82" width="38" height="46" rx="6" fill="#0F172A" stroke="#60A5FA" strokeWidth="2" />
          <text x="65" y="109" textAnchor="middle" fill="#60A5FA" fontSize="11" fontFamily="IBM Plex Mono">
            {voltage}V
          </text>
          {/* Resistor */}
          <rect x="175" y="29" width="90" height="32" rx="6" fill="#1E1B4B" stroke="#8B5CF6" strokeWidth="2" />
          <text x="220" y="49" textAnchor="middle" fill="#C4B5FD" fontSize="11" fontFamily="IBM Plex Mono">
            R = {resistance}Ω
          </text>
          {/* Ammeter */}
          <circle cx="220" cy="165" r="24" fill="#083344" stroke="#22D3EE" strokeWidth="2.5" />
          <text x="220" y="169" textAnchor="middle" fill="#22D3EE" fontSize="11" fontFamily="IBM Plex Mono">
            {revealed ? `${current.toFixed(2)}A` : '? A'}
          </text>
          <text x="220" y="108" textAnchor="middle" fill="#94A3B8" fontSize="11" fontFamily="IBM Plex Mono">
            {revealed ? `P = ${(voltage * current).toFixed(1)} W` : 'Predict current before running'}
          </text>
        </svg>
      );
    }

    if (activeLabId === 'physics-circuits') {
      const rEq = connection === 'series' ? r1 + r2 : (r1 * r2) / Math.max(0.1, r1 + r2);
      return (
        <svg viewBox="0 0 440 210" className="w-full h-52 rounded-xl bg-slate-950 border border-slate-800">
          <line x1="50" y1="105" x2="130" y2="105" stroke="#475569" strokeWidth="3.5" />
          <line x1="310" y1="105" x2="390" y2="105" stroke="#475569" strokeWidth="3.5" />
          {connection === 'series' ? (
            <>
              <rect x="130" y="88" width="70" height="34" rx="6" fill="#1E1B4B" stroke="#8B5CF6" strokeWidth="2" />
              <text x="165" y="109" textAnchor="middle" fill="#E9D5FF" fontSize="11" fontFamily="IBM Plex Mono">{r1}Ω</text>
              <line x1="200" y1="105" x2="240" y2="105" stroke="#475569" strokeWidth="3.5" />
              <rect x="240" y="88" width="70" height="34" rx="6" fill="#1E1B4B" stroke="#8B5CF6" strokeWidth="2" />
              <text x="275" y="109" textAnchor="middle" fill="#E9D5FF" fontSize="11" fontFamily="IBM Plex Mono">{r2}Ω</text>
            </>
          ) : (
            <>
              <line x1="130" y1="62" x2="130" y2="148" stroke="#475569" strokeWidth="3.5" />
              <line x1="310" y1="62" x2="310" y2="148" stroke="#475569" strokeWidth="3.5" />
              <line x1="130" y1="62" x2="310" y2="62" stroke="#475569" strokeWidth="3" />
              <line x1="130" y1="148" x2="310" y2="148" stroke="#475569" strokeWidth="3" />
              <rect x="180" y="45" width="80" height="34" rx="6" fill="#1E1B4B" stroke="#8B5CF6" strokeWidth="2" />
              <text x="220" y="66" textAnchor="middle" fill="#E9D5FF" fontSize="11" fontFamily="IBM Plex Mono">R₁={r1}Ω</text>
              <rect x="180" y="131" width="80" height="34" rx="6" fill="#1E1B4B" stroke="#60A5FA" strokeWidth="2" />
              <text x="220" y="152" textAnchor="middle" fill="#BFDBFE" fontSize="11" fontFamily="IBM Plex Mono">R₂={r2}Ω</text>
            </>
          )}
          <text x="220" y="192" textAnchor="middle" fill="#22D3EE" fontSize="12" fontFamily="IBM Plex Mono">
            {revealed ? `R_eq = ${rEq.toFixed(2)} Ω · I = ${(voltage / Math.max(0.1, rEq)).toFixed(2)} A` : `${connection.toUpperCase()} wiring · ${voltage}V`}
          </text>
        </svg>
      );
    }

    if (activeLabId === 'physics-projectile') {
      const g = 9.81;
      const rad = (projAngle * Math.PI) / 180;
      const range = (projSpeed * projSpeed * Math.sin(2 * rad)) / g;
      const hMax = (projSpeed * projSpeed * Math.sin(rad) * Math.sin(rad)) / (2 * g);
      const maxX = Math.max(range * 1.1, 45);
      const maxY = Math.max(hMax * 1.25, 18);
      const path = Array.from({ length: 41 }, (_, i) => {
        const x = (i / 40) * range;
        const y = x * Math.tan(rad) - (g * x * x) / (2 * projSpeed * projSpeed * Math.cos(rad) * Math.cos(rad));
        const px = 28 + (x / maxX) * 384;
        const py = 186 - (Math.max(0, y) / maxY) * 150;
        return `${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
      }).join(' ');
      return (
        <svg viewBox="0 0 440 210" className="w-full h-52 rounded-xl bg-slate-950 border border-slate-800">
          <line x1="24" y1="186" x2="416" y2="186" stroke="#475569" strokeWidth="1.5" />
          {revealed && <path d={path} fill="none" stroke="#22D3EE" strokeWidth="2.5" />}
          <circle cx="28" cy="186" r="5" fill="#8B5CF6" />
          <text x="16" y="22" fill="#94A3B8" fontSize="11" fontFamily="IBM Plex Mono">
            v = {projSpeed} m/s · θ = {projAngle}° {revealed ? `· R = ${range.toFixed(1)} m · H = ${hMax.toFixed(1)} m` : ''}
          </text>
        </svg>
      );
    }

    // Guided Programming Loop & Array Step Visualizer
    const runningSum = parsedArray
      .slice(0, Math.max(0, loopStep + 1))
      .filter((v) => v > loopThreshold)
      .reduce((a, b) => a + b, 0);

    return (
      <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-4">
        <p className="text-[11px] font-medium text-amber-300">
          {t('lab.guidedSimNotice', lang)}
        </p>
        <div className="flex flex-wrap gap-2">
          {parsedArray.map((val, idx) => {
            const active = idx === loopStep;
            const visited = idx <= loopStep;
            const matched = val > loopThreshold;
            return (
              <div
                key={idx}
                className={`px-3 py-2 rounded-lg border font-mono text-xs text-center min-w-[48px] transition-colors ${
                  active
                    ? 'border-cyan-300 bg-cyan-950 text-cyan-200'
                    : visited && matched
                    ? 'border-emerald-500 bg-emerald-950/60 text-emerald-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                <div className="text-[10px] text-slate-400">[{idx}]</div>
                <div className="font-bold text-sm">{val}</div>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-300">
          <span>
            i = {loopStep < 0 ? 'ready' : loopStep} · condition: arr[i] &gt; {loopThreshold} · total = {revealed ? runningSum : '—'}
          </span>
          {revealed && (
            <button
              onClick={() => setLoopStep((s) => (s + 1 >= parsedArray.length ? 0 : s + 1))}
              className="px-2.5 py-1 rounded bg-cyan-400 text-slate-950 font-semibold cursor-pointer"
            >
              Step Next
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          {t('lab.title', lang, bilingual)}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          {t('lab.subtitle', lang, bilingual)}
        </p>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: 'All Labs' },
            { id: 'mathematics', label: 'Mathematics Lab' },
            { id: 'physics', label: 'Physics Lab' },
            { id: 'programming', label: 'Programming Lab' },
          ] as const
        ).map((cat) => (
          <button
            key={cat.id}
            onClick={() => setCategoryFilter(cat.id)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              categoryFilter === cat.id
                ? 'bg-slate-900 dark:bg-blue-600 text-white border-transparent'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-500'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Lab Selector Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {filteredLabs.map((lab) => {
          const completed = data.labAttempts.some((a) => a.labId === lab.id);
          const Icon = lab.category === 'mathematics' ? Sigma : lab.category === 'physics' ? Zap : Code2;
          return (
            <button
              key={lab.id}
              onClick={() => switchLab(lab.id)}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                activeLabId === lab.id
                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <Icon className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
                {completed && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
              </div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">{lab.title}</p>
              <p className="text-[11px] text-slate-500 capitalize">{lab.category}</p>
            </button>
          );
        })}
      </div>

      {/* Active Lab Workspace */}
      <section className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-medium text-violet-700 dark:text-violet-400 capitalize">
              {activeLab.category} · Prerequisites: {activeLab.prerequisites.join(', ')}
            </p>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">{activeLab.title}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              <strong className="text-slate-800 dark:text-slate-200">{t('lab.objective', lang)}:</strong> {activeLab.objective}
            </p>
          </div>
          <button
            onClick={resetRun}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg hover:border-blue-500 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t('action.reset', lang)}
          </button>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-400">{activeLab.explanation}</p>

        {/* Parameters + Visualization */}
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Parameters</h3>
            {activeLabId === 'math-slope-diff' && (
              <div className="space-y-3 text-xs">
                <Slider label="Coefficient a" value={slopeA} min={-2} max={3} step={0.5} onChange={(v) => { setSlopeA(v); setRevealed(false); }} />
                <Slider label="Coefficient b" value={slopeB} min={-5} max={5} step={1} onChange={(v) => { setSlopeB(v); setRevealed(false); }} />
                <Slider label="Constant c" value={slopeC} min={-4} max={4} step={1} onChange={(v) => { setSlopeC(v); setRevealed(false); }} />
                <Slider label="Point x₀" value={slopeX0} min={-3} max={3} step={0.5} onChange={(v) => { setSlopeX0(v); setRevealed(false); }} />
              </div>
            )}
            {activeLabId === 'math-area-curve' && (
              <div className="space-y-3 text-xs">
                <Slider label="Coefficient a (ax²)" value={areaA} min={1} max={4} step={1} onChange={(v) => { setAreaA(v); setRevealed(false); }} />
                <Slider label="Constant b" value={areaB} min={0} max={4} step={1} onChange={(v) => { setAreaB(v); setRevealed(false); }} />
                <Slider label="Upper limit" value={areaUpper} min={1} max={4} step={0.5} onChange={(v) => { setAreaUpper(v); setRevealed(false); }} />
                <Slider label="Rectangles (n)" value={areaN} min={2} max={30} step={2} onChange={(v) => { setAreaN(v); setRevealed(false); }} />
              </div>
            )}
            {activeLabId === 'math-functions' && (
              <div className="space-y-3 text-xs">
                <Slider label="a" value={funcA} min={-2} max={3} step={1} onChange={(v) => { setFuncA(v === 0 ? 1 : v); setRevealed(false); }} />
                <Slider label="b" value={funcB} min={-8} max={8} step={1} onChange={(v) => { setFuncB(v); setRevealed(false); }} />
                <Slider label="c" value={funcC} min={-6} max={8} step={1} onChange={(v) => { setFuncC(v); setRevealed(false); }} />
              </div>
            )}
            {activeLabId === 'math-probability' && (
              <div className="space-y-3 text-xs">
                <Slider label="P(Heads) %" value={probP} min={10} max={90} step={10} onChange={(v) => { setProbP(v); setRevealed(false); }} />
                <Slider label="Trials (n)" value={probTrials} min={10} max={100} step={10} onChange={(v) => { setProbTrials(v); setRevealed(false); }} />
              </div>
            )}
            {activeLabId === 'physics-ohms-law' && (
              <div className="space-y-3 text-xs">
                <Slider label="Voltage V (Volts)" value={voltage} min={2} max={24} step={2} onChange={(v) => { setVoltage(v); setRevealed(false); }} />
                <Slider label="Resistance R (Ω)" value={resistance} min={1} max={20} step={1} onChange={(v) => { setResistance(v); setRevealed(false); }} />
              </div>
            )}
            {activeLabId === 'physics-circuits' && (
              <div className="space-y-3 text-xs">
                <div className="flex gap-2">
                  <button onClick={() => { setConnection('series'); setRevealed(false); }} className={`flex-1 py-2 rounded-lg border font-semibold cursor-pointer ${connection === 'series' ? 'bg-blue-700 text-white border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Series</button>
                  <button onClick={() => { setConnection('parallel'); setRevealed(false); }} className={`flex-1 py-2 rounded-lg border font-semibold cursor-pointer ${connection === 'parallel' ? 'bg-blue-700 text-white border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Parallel</button>
                </div>
                <Slider label="Voltage (V)" value={voltage} min={4} max={24} step={2} onChange={(v) => { setVoltage(v); setRevealed(false); }} />
                <Slider label="R₁ (Ω)" value={r1} min={2} max={16} step={2} onChange={(v) => { setR1(v); setRevealed(false); }} />
                <Slider label="R₂ (Ω)" value={r2} min={2} max={16} step={2} onChange={(v) => { setR2(v); setRevealed(false); }} />
              </div>
            )}
            {activeLabId === 'physics-projectile' && (
              <div className="space-y-3 text-xs">
                <Slider label="Launch Speed v (m/s)" value={projSpeed} min={10} max={35} step={1} onChange={(v) => { setProjSpeed(v); setRevealed(false); }} />
                <Slider label="Launch Angle θ (°)" value={projAngle} min={15} max={75} step={5} onChange={(v) => { setProjAngle(v); setRevealed(false); }} />
              </div>
            )}
            {activeLabId === 'prog-loop-array' && (
              <div className="space-y-3 text-xs">
                <label className="block font-medium text-slate-600 dark:text-slate-400">
                  Array values (comma-separated)
                  <input
                    type="text"
                    value={loopValues}
                    onChange={(e) => { setLoopValues(e.target.value); setRevealed(false); }}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  />
                </label>
                <Slider label="Threshold (>)" value={loopThreshold} min={0} max={12} step={1} onChange={(v) => { setLoopThreshold(v); setRevealed(false); }} />
              </div>
            )}

            {/* Prediction Challenge Box */}
            <div className="p-4 rounded-xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800 space-y-3">
              <p className="text-xs font-bold text-violet-800 dark:text-violet-300">{t('lab.predictionTitle', lang)}</p>
              <p className="text-xs text-slate-700 dark:text-slate-300">{activeLab.predictionPrompt}</p>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="any"
                  value={predictionInput}
                  onChange={(e) => setPredictionInput(e.target.value)}
                  placeholder={`Enter ${activeLab.predictionUnit || 'value'}`}
                  className="flex-1 px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  disabled={submitting}
                  onClick={() => {
                    if (activeLabId === 'prog-loop-array') setLoopStep(parsedArray.length - 1);
                    runSimulation();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  Run
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {renderVisualization()}

            {evalResult && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-sm font-bold text-slate-900 dark:text-white">{evalResult.actualLabel}</p>
                  <span className={`text-xs font-semibold ${
                    evalResult.predictionAccuracyLabel === 'Spot on'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : evalResult.predictionAccuracyLabel === 'Close estimate'
                      ? 'text-blue-700 dark:text-cyan-300'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}>
                    {evalResult.predictionAccuracyLabel}
                    {evalResult.predictionErrorPercent !== null ? ` (${evalResult.predictionErrorPercent}% diff)` : ''}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {evalResult.comparisonExplanation}
                </p>
                {evalResult.streakRecorded && (
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Experiment saved to your streak and XP history.
                  </p>
                )}
              </div>
            )}

            {/* Guided Observations */}
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t('lab.observations', lang)}</h3>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400 list-disc pl-5">
                {activeLab.observations.map((obs) => (
                  <li key={obs}>{obs}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Short Mastery Check */}
        <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <Beaker className="w-4 h-4 text-violet-600" />
            {t('lab.masteryCheck', lang)}
          </h3>
          <p className="text-sm text-slate-700 dark:text-slate-300">{activeLab.masteryQuestion}</p>
          <div className="flex flex-wrap gap-2">
            {activeLab.masteryOptions.map((opt) => (
              <button
                key={opt.id}
                onClick={() => { setMasteryAnswer(opt.id); setMasteryChecked(false); }}
                className={`px-4 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                  masteryAnswer === opt.id
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-cyan-200'
                    : 'border-slate-300 dark:border-slate-700 hover:border-blue-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
            <button
              disabled={!masteryAnswer || submitting}
              onClick={async () => {
                setMasteryChecked(true);
                const passed = masteryAnswer === activeLab.masteryCorrect;
                await runSimulation(passed);
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50"
            >
              Check Understanding
            </button>
          </div>
          {masteryChecked && (
            <div className={`p-3 rounded-lg text-xs border ${
              masteryAnswer === activeLab.masteryCorrect
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-900 dark:text-rose-200'
            }`}>
              <strong>{masteryAnswer === activeLab.masteryCorrect ? 'Correct!' : 'Review this step:'}</strong> {activeLab.masteryExplain}
              <button
                onClick={() => onStartMasteryTest(activeLab.subject, activeLab.topicId)}
                className="ml-3 underline font-semibold cursor-pointer"
              >
                Take Follow-Up Mastery Test
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Recent Lab History */}
      {data.labAttempts.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Saved Lab Experiments ({data.labAttempts.length})
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {data.labAttempts.slice(0, 6).map((a) => (
              <div key={a.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{a.labTitle}</p>
                  <p className="text-slate-500">
                    Predicted: {a.predictedValue ?? '—'} · Actual: {a.actualValue} {a.actualUnit} · {formatShortDate(a.createdAt)}
                  </p>
                </div>
                <span className="font-semibold text-blue-700 dark:text-cyan-300">
                  {a.predictionAccuracyLabel} {a.masteryCheckPassed ? '· Check passed' : ''}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex justify-between text-slate-700 dark:text-slate-300">
        <span>{label}</span>
        <span className="font-mono font-semibold tabular-nums">{value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-blue-600 cursor-pointer"
      />
    </label>
  );
}
