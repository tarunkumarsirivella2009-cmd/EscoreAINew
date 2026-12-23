export type LabCategory = 'mathematics' | 'physics' | 'programming';

export type LabId =
  | 'math-slope-diff'
  | 'math-area-curve'
  | 'math-functions'
  | 'math-probability'
  | 'physics-ohms-law'
  | 'physics-circuits'
  | 'physics-projectile'
  | 'prog-loop-array';

export interface LabEvaluation {
  labId: LabId;
  category: LabCategory;
  actualValue: number;
  actualUnit: string;
  actualLabel: string;
  secondaryValues: Record<string, number | string>;
  predictionErrorPercent: number | null;
  predictionAccuracyLabel: 'Spot on' | 'Close estimate' | 'Needs review' | 'No prediction';
  comparisonExplanation: string;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Deterministic Physics: Ohm's Law (I = V / R, P = V * I)
 */
export function evaluateOhmsLaw(
  voltage: number,
  resistance: number,
  predictedCurrent: number | null,
): LabEvaluation {
  const safeR = Math.max(0.5, resistance);
  const safeV = Math.max(0, voltage);
  const current = round3(safeV / safeR);
  const power = round2(safeV * current);

  return buildComparison(
    'physics-ohms-law',
    'physics',
    current,
    'A',
    `Current I = V / R = ${safeV}V / ${safeR}Ω = ${current} A`,
    { voltage: safeV, resistance: safeR, powerWatts: power },
    predictedCurrent,
    `By Ohm's Law, current is directly proportional to voltage and inversely proportional to resistance. Increasing resistance reduces current flow proportionally.`,
  );
}

/**
 * Deterministic Physics: Series & Parallel equivalent resistance & current
 */
export function evaluateCircuits(
  voltage: number,
  r1: number,
  r2: number,
  connection: 'series' | 'parallel',
  predictedReq: number | null,
): LabEvaluation {
  const safeR1 = Math.max(1, r1);
  const safeR2 = Math.max(1, r2);
  const rEq =
    connection === 'series'
      ? round2(safeR1 + safeR2)
      : round2((safeR1 * safeR2) / (safeR1 + safeR2));
  const totalCurrent = round3(Math.max(0, voltage) / Math.max(0.1, rEq));

  return buildComparison(
    'physics-circuits',
    'physics',
    rEq,
    'Ω',
    connection === 'series'
      ? `Series R_eq = R1 + R2 = ${safeR1} + ${safeR2} = ${rEq} Ω`
      : `Parallel R_eq = (R1 × R2) / (R1 + R2) = ${rEq} Ω`,
    { connection, r1: safeR1, r2: safeR2, totalCurrentA: totalCurrent, voltage },
    predictedReq,
    connection === 'series'
      ? 'In series, charge must pass through both resistors sequentially, so resistances add directly.'
      : 'In parallel, multiple branches share the voltage, so equivalent resistance is always smaller than the smallest individual resistor.',
  );
}

/**
 * Deterministic Physics: Projectile Motion (g = 9.81 m/s^2)
 */
export function evaluateProjectile(
  speed: number,
  angleDeg: number,
  predictedRange: number | null,
): LabEvaluation {
  const g = 9.81;
  const rad = (Math.max(5, Math.min(85, angleDeg)) * Math.PI) / 180;
  const v = Math.max(1, speed);
  const range = round2((v * v * Math.sin(2 * rad)) / g);
  const maxHeight = round2((v * v * Math.sin(rad) * Math.sin(rad)) / (2 * g));
  const flightTime = round2((2 * v * Math.sin(rad)) / g);

  return buildComparison(
    'physics-projectile',
    'physics',
    range,
    'm',
    `Range R = v² sin(2θ) / g = ${range} m`,
    { speed: v, angleDeg, maxHeightM: maxHeight, flightTimeS: flightTime },
    predictedRange,
    'Maximum horizontal range occurs at 45° because sin(2θ) reaches its peak value of 1. Complementary angles like 30° and 60° share the same range.',
  );
}

/**
 * Deterministic Math: Slope & Differentiation for f(x) = a*x^2 + b*x + c
 */
export function evaluateSlopeDiff(
  a: number,
  b: number,
  c: number,
  x0: number,
  predictedSlope: number | null,
): LabEvaluation {
  const y0 = round2(a * x0 * x0 + b * x0 + c);
  const slope = round2(2 * a * x0 + b);

  return buildComparison(
    'math-slope-diff',
    'mathematics',
    slope,
    '',
    `f′(${x0}) = 2(${a})(${x0}) + ${b} = ${slope}`,
    { a, b, c, x0, y0, tangentIntercept: round2(y0 - slope * x0) },
    predictedSlope,
    `Using the power rule, the derivative of ax² + bx + c is f′(x) = 2ax + b. At x = ${x0}, the tangent line rises by ${slope} units per 1 unit increase in x. Constant c shifts the curve vertically without changing its slope.`,
  );
}

/**
 * Deterministic Math: Definite integral area under f(x) = a*x^2 + b over [0, upper]
 */
export function evaluateAreaCurve(
  a: number,
  b: number,
  upper: number,
  intervals: number,
  predictedArea: number | null,
): LabEvaluation {
  const safeUpper = Math.max(0.5, upper);
  const n = Math.max(2, Math.min(40, Math.round(intervals)));
  const dx = safeUpper / n;
  let riemannLeft = 0;
  let riemannMid = 0;
  for (let i = 0; i < n; i++) {
    const xl = i * dx;
    const xm = (i + 0.5) * dx;
    riemannLeft += (a * xl * xl + b) * dx;
    riemannMid += (a * xm * xm + b) * dx;
  }
  const exact = round3((a * Math.pow(safeUpper, 3)) / 3 + b * safeUpper);

  return buildComparison(
    'math-area-curve',
    'mathematics',
    exact,
    'units²',
    `Exact ∫₀^${safeUpper} (${a}x² + ${b}) dx = ${exact}`,
    {
      a,
      b,
      upper: safeUpper,
      intervals: n,
      riemannLeft: round3(riemannLeft),
      riemannMid: round3(riemannMid),
      approxError: round3(Math.abs(exact - riemannMid)),
    },
    predictedArea,
    'Integration finds the exact signed area by taking the limit of Riemann rectangles as Δx approaches 0. More rectangles shrink the approximation error.',
  );
}

/**
 * Deterministic Math: Quadratic vertex & discriminant explorer
 */
export function evaluateQuadraticFunctions(
  a: number,
  b: number,
  c: number,
  predictedDiscriminant: number | null,
): LabEvaluation {
  const safeA = a === 0 ? 1 : a;
  const discriminant = round2(b * b - 4 * safeA * c);
  const vertexX = round2(-b / (2 * safeA));
  const vertexY = round2(safeA * vertexX * vertexX + b * vertexX + c);
  const rootNature =
    discriminant > 0 ? '2 distinct real roots' : discriminant === 0 ? '1 repeated real root' : 'No real roots (complex)';

  return buildComparison(
    'math-functions',
    'mathematics',
    discriminant,
    '',
    `Δ = b² − 4ac = (${b})² − 4(${safeA})(${c}) = ${discriminant}`,
    { a: safeA, b, c, vertexX, vertexY, rootNature },
    predictedDiscriminant,
    'The discriminant Δ determines how many times the parabola crosses the x-axis: positive gives 2 crossings, zero touches at the vertex, and negative stays entirely above or below.',
  );
}

/**
 * Deterministic Math: Theoretical probability vs simulated count
 */
export function evaluateProbability(
  headsProbPercent: number,
  trials: number,
  observedHeads: number,
  predictedExpectedHeads: number | null,
): LabEvaluation {
  const p = Math.max(0.05, Math.min(0.95, headsProbPercent / 100));
  const expected = round2(p * trials);
  const empiricalPct = round2((observedHeads / Math.max(1, trials)) * 100);

  return buildComparison(
    'math-probability',
    'mathematics',
    expected,
    'heads',
    `Expected Heads E[X] = n × p = ${trials} × ${p.toFixed(2)} = ${expected}`,
    { trials, observedHeads, empiricalPct, theoreticalPct: headsProbPercent },
    predictedExpectedHeads,
    'Individual trials vary randomly, but expected value is always n × p. Over larger trial counts, observed frequency typically converges closer to the theoretical probability.',
  );
}

/**
 * Deterministic Programming Lab: Guided array sum / threshold simulation
 */
export function evaluateLoopArray(
  values: number[],
  threshold: number,
  predictedSumAbove: number | null,
): LabEvaluation {
  const filtered = values.filter((v) => v > threshold);
  const sum = filtered.reduce((acc, v) => acc + v, 0);

  return buildComparison(
    'prog-loop-array',
    'programming',
    sum,
    '',
    `Loop sum of elements > ${threshold}: [${filtered.join(', ') || 'none'}] = ${sum}`,
    { countMatched: filtered.length, arrayLength: values.length, threshold },
    predictedSumAbove,
    'The loop visits each index i from 0 to length − 1. Only elements strictly greater than the threshold pass the conditional check (>) and get added to total.',
  );
}

function buildComparison(
  labId: LabId,
  category: LabCategory,
  actualValue: number,
  actualUnit: string,
  actualLabel: string,
  secondaryValues: Record<string, number | string>,
  predicted: number | null,
  explanation: string,
): LabEvaluation {
  if (predicted === null || !Number.isFinite(predicted)) {
    return {
      labId,
      category,
      actualValue,
      actualUnit,
      actualLabel,
      secondaryValues,
      predictionErrorPercent: null,
      predictionAccuracyLabel: 'No prediction',
      comparisonExplanation: explanation,
    };
  }

  const denom = Math.max(Math.abs(actualValue), 1);
  const errPct = round2((Math.abs(predicted - actualValue) / denom) * 100);
  const accuracyLabel =
    errPct <= 5 ? 'Spot on' : errPct <= 20 ? 'Close estimate' : 'Needs review';

  const diff = round2(predicted - actualValue);
  const comparisonText =
    errPct <= 5
      ? `Excellent intuition! Your prediction (${predicted}${actualUnit ? ` ${actualUnit}` : ''}) closely matched the calculated result (${actualValue}${actualUnit ? ` ${actualUnit}` : ''}).`
      : `Your prediction (${predicted}${actualUnit ? ` ${actualUnit}` : ''}) differed by ${Math.abs(diff)}${actualUnit ? ` ${actualUnit}` : ''} (${errPct}% off) from the actual value (${actualValue}${actualUnit ? ` ${actualUnit}` : ''}).`;

  return {
    labId,
    category,
    actualValue,
    actualUnit,
    actualLabel,
    secondaryValues,
    predictionErrorPercent: errPct,
    predictionAccuracyLabel: accuracyLabel,
    comparisonExplanation: `${comparisonText} ${explanation}`,
  };
}
