import { GoogleGenAI } from '@google/genai';
import type {
  EducationLevel,
  TopicExplorerDiscipline,
  TopicExplorerSimulationId,
  TopicVisualContent,
} from '../src/types/escore.ts';

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || !key.trim() || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function normalizeCacheKey(
  educationLevel: string,
  subject: string,
  topicTitle: string,
  language: 'en' | 'te' | 'hi',
): string {
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u0900-\u097f\u0c00-\u0c7f]+/g, '-').replace(/^-|-$/g, '');
  return `${clean(educationLevel)}__${clean(subject)}__${clean(topicTitle)}__${language}`;
}

export function matchTopicSimulation(
  topicTitle: string,
  subject: string,
): { discipline: TopicExplorerDiscipline; simulationId: TopicExplorerSimulationId } | null {
  const t = `${topicTitle} ${subject}`.toLowerCase();
  const topicOnly = topicTitle.toLowerCase();

  // Physics
  if (/total internal reflection|\btir\b|critical angle|snell/.test(topicOnly)) {
    return { discipline: 'physics', simulationId: 'total_internal_reflection' };
  }
  if (/fib(?:er|re)\s*optic|optical\s*fib(?:er|re)|waveguide/.test(topicOnly)) {
    return { discipline: 'physics', simulationId: 'fiber_optics' };
  }
  if (/semiconductor|p-?n\s*junction|diode|depletion|doping|transistor/.test(topicOnly)) {
    return { discipline: 'physics', simulationId: 'semiconductor_pn' };
  }
  if (/hall\s*effect|hall\s*voltage|lorentz.*conductor/.test(topicOnly)) {
    return { discipline: 'physics', simulationId: 'hall_effect' };
  }

  // Mathematics
  if (/differentiat|derivative|chain\s*rule|tangent|\bslope\b|calculus.*rate/.test(topicOnly)) {
    return { discipline: 'mathematics', simulationId: 'differentiation_tangent' };
  }
  if (/integrat|antiderivative|area\s*under|riemann|definite\s*integral/.test(topicOnly)) {
    return { discipline: 'mathematics', simulationId: 'integration_area' };
  }
  if (/matric|matrix|determinant|\beigen\b|linear\s*transform/.test(topicOnly)) {
    return { discipline: 'mathematics', simulationId: 'matrices_transform' };
  }
  if (/trigonom|unit\s*circle|\bsin\b|\bcos\b|\btan\b|\bradian/.test(topicOnly)) {
    return { discipline: 'mathematics', simulationId: 'trigonometry_unit_circle' };
  }

  // Chemistry
  if (/atomic\s*structure|\bbohr\b|\batoms?\b|electron\s*shell|quantum\s*number|\borbital/.test(topicOnly)) {
    return { discipline: 'chemistry', simulationId: 'atomic_structure' };
  }
  if (/chemical\s*bond|ionic\s*bond|covalent|valence|\blewis\b/.test(topicOnly)) {
    return { discipline: 'chemistry', simulationId: 'chemical_bonding' };
  }
  if (/electroly|faraday|\banode\b|\bcathode\b|electrochem/.test(topicOnly)) {
    return { discipline: 'chemistry', simulationId: 'electrolysis' };
  }

  // Computer Science
  if (/data\s*structure|\bstack\b|\bqueue\b|linked\s*list|binary\s*tree|\barrays?\b|hash\s*table|\bheap\b/.test(topicOnly)) {
    return { discipline: 'computer_science', simulationId: 'data_structures' };
  }
  if (/\bsort(?:ing)?\b|bubble\s*sort|selection\s*sort|merge\s*sort|quick\s*sort|algorithm|big[\s-]*o/.test(topicOnly)) {
    return { discipline: 'computer_science', simulationId: 'algorithm_sorting' };
  }
  if (/operating\s*system|\bos\b|process\s*state|scheduling|memory\s*management|\bpaging\b|deadlock|\bthread/.test(topicOnly)) {
    return { discipline: 'computer_science', simulationId: 'os_process_memory' };
  }

  // Biology
  if (/human\s*heart|cardiac|circulat|ventricle|atrium|blood\s*flow/.test(topicOnly)) {
    return { discipline: 'biology', simulationId: 'human_heart' };
  }
  if (/photosynth|chloroplast|calvin\s*cycle|thylakoid|light\s*reaction/.test(topicOnly)) {
    return { discipline: 'biology', simulationId: 'photosynthesis' };
  }
  if (/cell\s*structure|organelle|mitochondri|nucleus|eukaryot|prokaryot|plant\s*cell|animal\s*cell/.test(topicOnly)) {
    return { discipline: 'biology', simulationId: 'cell_structure' };
  }

  // Secondary check using subject context only for unambiguous short titles
  if (/physics|optics|electronics/.test(t) && /refract|ray|light/.test(topicOnly)) {
    return { discipline: 'physics', simulationId: 'total_internal_reflection' };
  }
  return null;
}

export function inferDiscipline(subject: string, topicTitle: string): TopicExplorerDiscipline {
  const s = `${subject} ${topicTitle}`.toLowerCase();
  if (/phys|optic|electr|mech|thermo|wave|quantum/.test(s)) return 'physics';
  if (/math|calc|alg|geom|trig|stat|prob|matrix/.test(s)) return 'mathematics';
  if (/chem|acid|bond|atom|molec|react|organic/.test(s)) return 'chemistry';
  if (/computer|cse|program|algo|data\s*struct|operating|software|ai|ml|dbms|network/.test(s)) return 'computer_science';
  if (/bio|botan|zool|anat|cell|heart|gene|eco/.test(s)) return 'biology';
  return 'general';
}

function isTopicAmbiguous(topicTitle: string): boolean {
  const clean = topicTitle.trim();
  if (clean.length < 3) return true;
  if (/^(unit|chapter|module|topic|part|section|misc|other|tbd|note|intro)\s*\d*$/i.test(clean)) return true;
  return false;
}

function levelTier(level: EducationLevel): 'school' | 'intermediate' | 'btech' {
  if (level.startsWith('B.Tech')) return 'btech';
  if (level.startsWith('Intermediate')) return 'intermediate';
  return 'school';
}

interface CuratedSpec {
  discipline: TopicExplorerDiscipline;
  visualCaption: string;
  simpleDefinition: string;
  beginnerExplanation: string;
  btechNote: string;
  stepByStepWorking: string[];
  keyTerms: Array<{ term: string; meaning: string }>;
  formulas: Array<{ label: string; expression: string }>;
  diagramComponents: Array<{ label: string; role: string }>;
  realWorldApplications: string[];
  workedExamples: Record<'school' | 'intermediate' | 'btech', Array<{ title: string; problem: string; steps: string[]; answer: string }>>;
  selfCheckQuestions: Array<{ id: string; prompt: string; options: string[]; correctIndex: number; explanation: string }>;
}

const CURATED_LIBRARY: Record<TopicExplorerSimulationId, CuratedSpec> = {
  total_internal_reflection: {
    discipline: 'physics',
    visualCaption: 'Interactive ray diagram showing incident angle θ₁, critical angle θc, refraction into a rarer medium, and total internal reflection.',
    simpleDefinition: 'Total Internal Reflection (TIR) happens when light travelling from a denser medium toward a rarer medium strikes the boundary at an angle greater than the critical angle θc, so 100% of the light reflects back inside.',
    beginnerExplanation: 'When light moves from glass or water into air, it bends away from the normal. As you tilt the beam further, the outgoing ray slides along the surface at 90°—that exact tilt is the critical angle. Tilt even a tiny bit past it and the light cannot escape; the boundary acts like a perfect mirror.',
    btechNote: 'From Snell’s law n₁ sin θ₁ = n₂ sin θ₂ with θ₂ = 90°, θc = arcsin(n₂ / n₁). For θ₁ > θc, sin θ₂ > 1 has no real solution, producing an evanescent field at the interface and complete internal reflection with zero refractive transmission loss.',
    stepByStepWorking: [
      'Confirm light moves from a higher refractive index (n₁) to a lower one (n₂ < n₁).',
      'Measure both incident angle θ₁ and refracted angle θ₂ from the normal line (perpendicular to the boundary).',
      'Compute the critical angle θc = arcsin(n₂ / n₁).',
      'If θ₁ < θc, light refracts out into the rarer medium; at θ₁ = θc it grazes at 90°; for θ₁ > θc it reflects completely inside.',
    ],
    keyTerms: [
      { term: 'Critical Angle (θc)', meaning: 'Incident angle where the refracted ray travels along the boundary (θ₂ = 90°).' },
      { term: 'Normal Line', meaning: 'Imaginary line drawn perpendicular to the surface at the point of incidence.' },
      { term: 'Denser / Rarer Medium', meaning: 'Media with higher (n₁) vs. lower (n₂) optical refractive index.' },
    ],
    formulas: [
      { label: 'Snell’s Law', expression: 'n₁ sin θ₁ = n₂ sin θ₂' },
      { label: 'Critical Angle', expression: 'sin θc = n₂ / n₁  (requires n₁ > n₂)' },
    ],
    diagramComponents: [
      { label: 'Incident Ray', role: 'Incoming light beam travelling inside the optically denser medium (n₁).' },
      { label: 'Refracted / Grazing Ray', role: 'Light that bends away from the normal into air when θ₁ ≤ θc.' },
      { label: 'Reflected Ray', role: 'Light bounced back completely inside the denser medium when θ₁ > θc.' },
      { label: 'Normal (dashed)', role: 'Reference line at 90° to the interface from which all angles are measured.' },
    ],
    realWorldApplications: [
      'Optical fibres carrying high-speed internet signals across oceans.',
      'Prisms inside binoculars, cameras, and periscopes for crisp reflection.',
      'Sparkling brilliance of cut diamonds (low critical angle ≈ 24.4°).',
      'Medical endoscopes letting doctors view internal organs without surgery.',
    ],
    workedExamples: {
      school: [{
        title: 'Water-to-Air Critical Angle',
        problem: 'Water has n₁ = 1.33 and air has n₂ = 1.00. At what angle does light just skim along the surface?',
        steps: ['Use sin θc = n₂ / n₁ = 1.00 / 1.33 ≈ 0.752.', 'Take inverse sine: θc = arcsin(0.752) ≈ 48.8°.'],
        answer: '48.8° (any angle larger than 48.8° reflects fully inside water).',
      }],
      intermediate: [{
        title: 'Glass Prism TIR Check',
        problem: 'Light hits a glass–air boundary (n = 1.50) at θ₁ = 45°. Will TIR occur?',
        steps: ['Compute θc = arcsin(1.00 / 1.50) = arcsin(0.667) ≈ 41.8°.', 'Compare: 45° > 41.8°.'],
        answer: 'Yes — total internal reflection occurs, reflecting at 45° inside the glass.',
      }],
      btech: [{
        title: 'Core–Cladding Threshold',
        problem: 'An optical core (n₁ = 1.48) is surrounded by cladding (n₂ = 1.45). Find θc inside the core.',
        steps: ['Apply sin θc = n₂ / n₁ = 1.45 / 1.48 ≈ 0.9797.', 'θc = arcsin(0.9797) ≈ 78.4°.'],
        answer: '78.4° relative to the boundary normal.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'tir-1',
        prompt: 'Which condition is strictly required for Total Internal Reflection to happen?',
        options: ['Light travels from rarer to denser medium', 'Light travels from denser to rarer medium with θ₁ > θc', 'Light strikes exactly along the normal (0°)', 'Both media have identical refractive indices'],
        correctIndex: 1,
        explanation: 'TIR requires n₁ > n₂ and an incident angle greater than the critical angle θc.',
      },
      {
        id: 'tir-2',
        prompt: 'When θ₁ equals the critical angle θc, what is the angle of refraction θ₂?',
        options: ['0°', '45°', '90°', '180°'],
        correctIndex: 2,
        explanation: 'By definition, at the critical angle the refracted ray grazes the interface at 90° from the normal.',
      },
    ],
  },
  fiber_optics: {
    discipline: 'physics',
    visualCaption: 'Optical fibre cross-section showing core (n₁), cladding (n₂), protective jacket, acceptance cone, and repeated TIR bounces.',
    simpleDefinition: 'Fibre optics transmits information as pulses of light inside a thin glass or plastic core kept completely trapped by cladding with a slightly lower refractive index.',
    beginnerExplanation: 'Think of a hollow tunnel lined with perfect mirrors—except there is no silver coating! Instead, the central glass core bends light back every time it hits the cladding wall at a shallow angle, guiding signals smoothly around gentle curves.',
    btechNote: 'Signal containment relies on NA = √(n₁² − n₂²) = sin θ_max (in air). Keeping the launch angle within the acceptance cone guarantees internal reflection exceeds θc at every core–cladding boundary, minimizing attenuation and modal dispersion.',
    stepByStepWorking: [
      'Light enters the end face within the acceptance cone (angle ≤ θ_max).',
      'Refraction at the air–core interface bends the ray shallower inside the core.',
      'The ray meets the core–cladding boundary at an angle greater than θc.',
      'Total internal reflection repeats along the entire length of the fibre to the receiver.',
    ],
    keyTerms: [
      { term: 'Core (n₁)', meaning: 'Ultra-pure inner glass strand guiding the light signal.' },
      { term: 'Cladding (n₂)', meaning: 'Outer optical layer with n₂ < n₁ that enables TIR.' },
      { term: 'Numerical Aperture (NA)', meaning: 'Light-gathering ability: NA = √(n₁² − n₂²).' },
    ],
    formulas: [
      { label: 'Numerical Aperture', expression: 'NA = √(n₁² − n₂²)' },
      { label: 'Acceptance Angle (in air)', expression: 'θ_max = arcsin(NA)' },
    ],
    diagramComponents: [
      { label: 'Core', role: 'High-index glass centre (n₁) carrying modulated light pulses.' },
      { label: 'Cladding', role: 'Lower-index layer (n₂ < n₁) ensuring TIR and preventing crosstalk.' },
      { label: 'Protective Jacket', role: 'Polymer coating protecting the fragile glass against moisture and bending.' },
      { label: 'Acceptance Cone', role: 'Maximum entry angle range that stays trapped inside the core.' },
    ],
    realWorldApplications: [
      'Submarine fibre cables linking continents at terabit speeds.',
      'Broadband FTTH (Fibre to the Home) internet and data centre interconnects.',
      'Surgical endoscopes and industrial laser delivery systems.',
    ],
    workedExamples: {
      school: [{
        title: 'Why Is Cladding Necessary?',
        problem: 'If two bare glass fibres touch each other without cladding, what happens to the light?',
        steps: ['Light can leak into the neighbouring fibre because n is the same.', 'Adding lower-index cladding (n₂ < n₁) restores the TIR boundary.'],
        answer: 'Cladding keeps light trapped and prevents signal leakage between fibres.',
      }],
      intermediate: [{
        title: 'Finding Numerical Aperture',
        problem: 'A fibre has core n₁ = 1.50 and cladding n₂ = 1.47. Calculate its Numerical Aperture.',
        steps: ['Compute n₁² − n₂² = 2.25 − 2.1609 = 0.0891.', 'Take square root: NA = √0.0891 ≈ 0.298.'],
        answer: 'NA ≈ 0.30 (acceptance angle ≈ 17.4° in air).',
      }],
      btech: [{
        title: 'Maximum Acceptance Angle',
        problem: 'Given n₁ = 1.48, n₂ = 1.44 in air (n₀ = 1), compute θ_max.',
        steps: ['NA = √(1.48² − 1.44²) = √(2.1904 − 2.0736) = √0.1168 ≈ 0.3418.', 'θ_max = arcsin(0.3418) ≈ 20.0°.'],
        answer: 'θ_max ≈ 20.0° half-angle.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'fo-1',
        prompt: 'How must the refractive indices of core (n₁) and cladding (n₂) compare?',
        options: ['n₁ < n₂', 'n₁ = n₂', 'n₁ > n₂', 'No relationship is required'],
        correctIndex: 2,
        explanation: 'Total internal reflection requires the core index n₁ to exceed the cladding index n₂.',
      },
      {
        id: 'fo-2',
        prompt: 'What happens if light enters at an angle larger than the acceptance angle?',
        options: ['It speeds up indefinitely', 'It leaks into the cladding and is lost', 'It reverses wavelength', 'It turns into DC current'],
        correctIndex: 1,
        explanation: 'Rays outside the acceptance cone strike the core–cladding wall below θc and escape into the cladding.',
      },
    ],
  },
  semiconductor_pn: {
    discipline: 'physics',
    visualCaption: 'Interactive p-n junction showing majority carriers, depletion region width, barrier potential, and bias response.',
    simpleDefinition: 'A p-n junction forms when p-type (extra holes) and n-type (extra electrons) semiconductors meet, creating a barrier that lets current flow easily in one direction only.',
    beginnerExplanation: 'Right at the seam, wandering electrons and holes cancel each other out, leaving a thin empty zone called the depletion region. Connecting a battery in forward bias squeezes that zone shut so current glides through; reverse bias stretches it wider and blocks current.',
    btechNote: 'Built-in potential V_bi ≈ 0.7 V (Si) or 0.3 V (Ge) balances drift and diffusion currents at equilibrium. Forward bias V > 0 lowers the barrier to (V_bi − V), exponentially increasing minority-carrier injection via the Shockley diode equation.',
    stepByStepWorking: [
      'Form a junction between hole-rich p-type and electron-rich n-type silicon.',
      'Diffusion near the boundary creates fixed immobile ions and a depletion zone.',
      'Apply forward bias (+ to p, − to n) to narrow the depletion zone and conduct.',
      'Apply reverse bias (− to p, + to n) to widen the barrier and block bulk current.',
    ],
    keyTerms: [
      { term: 'Depletion Region', meaning: 'Charge-free barrier zone containing fixed ionized donor and acceptor atoms.' },
      { term: 'Forward Bias', meaning: 'Positive voltage on p-side reduces the barrier and allows current.' },
      { term: 'Reverse Bias', meaning: 'Positive voltage on n-side widens the barrier and blocks current.' },
    ],
    formulas: [
      { label: 'Shockley Diode Equation', expression: 'I = I_s (e^(V / nV_T) − 1)' },
      { label: 'Silicon Barrier Voltage', expression: 'V_bi ≈ 0.7 V at room temperature' },
    ],
    diagramComponents: [
      { label: 'P-Type Region', role: 'Doped with trivalent atoms; majority carriers are mobile holes (+).' },
      { label: 'N-Type Region', role: 'Doped with pentavalent atoms; majority carriers are free electrons (−).' },
      { label: 'Depletion Zone', role: 'Insulating barrier whose width shrinks in forward bias and expands in reverse bias.' },
    ],
    realWorldApplications: [
      'AC-to-DC bridge rectifiers in phone and laptop chargers.',
      'LEDs (light-emitting diodes) and solar photovoltaic cells.',
      'Logic gates and billions of MOSFET switches inside modern CPUs.',
    ],
    workedExamples: {
      school: [{
        title: 'Forward vs Reverse Bias',
        problem: 'If you flip a battery connected to an LED and it stops glowing, why?',
        steps: ['Flipping polarity puts the LED in reverse bias.', 'The depletion barrier widens and blocks current flow.'],
        answer: 'The junction is reverse-biased, preventing charge carriers from crossing.',
      }],
      intermediate: [{
        title: 'Current Limiting Resistor',
        problem: 'A 5 V supply powers a silicon diode (0.7 V drop) in series with 430 Ω. Find I.',
        steps: ['Voltage across resistor = 5 − 0.7 = 4.3 V.', 'I = V / R = 4.3 / 430 = 0.01 A.'],
        answer: '10 mA.',
      }],
      btech: [{
        title: 'Barrier Reduction',
        problem: 'If equilibrium V_bi = 0.72 V and forward bias V_f = 0.50 V is applied, what effective barrier remains?',
        steps: ['Subtract applied forward voltage from V_bi.', 'V_eff = 0.72 − 0.50 = 0.22 V.'],
        answer: '0.22 V effective junction barrier.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'pn-1',
        prompt: 'What happens to the depletion region width under forward bias?',
        options: ['It becomes wider', 'It narrows sharply', 'It turns into a metal', 'It disappears only in insulators'],
        correctIndex: 1,
        explanation: 'Forward bias opposes the built-in electric field, narrowing the depletion zone so carriers cross easily.',
      },
      {
        id: 'pn-2',
        prompt: 'Which are the majority carriers in an n-type semiconductor?',
        options: ['Protons', 'Holes', 'Free electrons', 'Neutrons'],
        correctIndex: 2,
        explanation: 'Pentavalent dopants donate extra free electrons, making electrons the majority carriers.',
      },
    ],
  },
  hall_effect: {
    discipline: 'physics',
    visualCaption: '3D-style conducting slab showing current I, magnetic field B, Lorentz deflection force, charge buildup, and Hall voltage V_H.',
    simpleDefinition: 'The Hall Effect is the creation of a measurable sideways voltage across a conductor carrying current inside a perpendicular magnetic field.',
    beginnerExplanation: 'Imagine moving charges walking down a corridor while a magnetic side-wind pushes them toward one wall. Charges pile up on one side, creating a sideways electric voltage that scientists can read to know both the magnet strength and whether the carriers are positive or negative.',
    btechNote: 'At steady state, electric and magnetic Lorentz forces balance: qE_H = qv_d B. Expressing drift velocity via J = nqv_d yields V_H = (I·B) / (n·q·t), allowing direct extraction of carrier sign, density n, and Hall coefficient R_H = 1/(nq).',
    stepByStepWorking: [
      'Pass a steady current I along the x-axis of a thin slab of thickness t.',
      'Apply a perpendicular magnetic field B along the z-axis.',
      'Lorentz force F = q(v × B) pushes carriers toward one transverse edge.',
      'Accumulated charges produce the transverse Hall voltage V_H until forces balance.',
    ],
    keyTerms: [
      { term: 'Hall Voltage (V_H)', meaning: 'Transverse voltage measured perpendicular to both current I and field B.' },
      { term: 'Hall Coefficient (R_H)', meaning: 'Material constant R_H = 1 / (nq); its sign identifies n-type vs p-type.' },
      { term: 'Lorentz Force', meaning: 'Deflecting force F = q(v × B) acting on moving charge carriers.' },
    ],
    formulas: [
      { label: 'Hall Voltage', expression: 'V_H = (I · B) / (n · q · t)' },
      { label: 'Hall Coefficient', expression: 'R_H = E_y / (J_x · B) = 1 / (n · q)' },
    ],
    diagramComponents: [
      { label: 'Current I', role: 'Longitudinal charge flow along the conducting slab.' },
      { label: 'Magnetic Field B', role: 'Perpendicular field deflecting moving carriers sideways.' },
      { label: 'Accumulated Edge Charges', role: 'Positive and negative buildup establishing transverse voltage V_H.' },
    ],
    realWorldApplications: [
      'Smartphone flip-cover sensors and laptop lid detectors.',
      'Brushless DC motor speed sensors and ABS wheel speed detectors.',
      'Characterizing carrier concentration in silicon wafers and labs.',
    ],
    workedExamples: {
      school: [{
        title: 'Doubling the Magnetic Field',
        problem: 'If current and thickness stay constant and magnetic field B doubles, how does V_H change?',
        steps: ['V_H is directly proportional to B.', 'Doubling B doubles the deflecting force and steady-state buildup.'],
        answer: 'Hall voltage V_H doubles.',
      }],
      intermediate: [{
        title: 'Identifying Semiconductor Type',
        problem: 'A slab shows opposite polarity of V_H compared to a known p-type sample. What is it?',
        steps: ['Polarity of V_H depends on carrier charge sign q.', 'Opposite polarity means negatively charged carriers dominate.'],
        answer: 'It is an n-type semiconductor (electrons are majority carriers).',
      }],
      btech: [{
        title: 'Calculating Hall Voltage',
        problem: 'I = 0.2 A, B = 0.5 T, t = 1 mm, n = 10²² m⁻³, q = 1.6×10⁻¹⁹ C. Estimate V_H.',
        steps: ['Numerator: 0.2 × 0.5 = 0.1.', 'Denominator: 10²² × 1.6×10⁻¹⁹ × 10⁻³ = 1.6.', 'V_H = 0.1 / 1.6 = 0.0625 V.'],
        answer: '62.5 mV.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'hall-1',
        prompt: 'What physical quantity does the sign of the Hall coefficient reveal?',
        options: ['Color of the slab', 'Whether carriers are positive (holes) or negative (electrons)', 'Melting point', 'Speed of light in air'],
        correctIndex: 1,
        explanation: 'Electrons and holes deflect to the same side when moving opposite ways, yielding opposite transverse voltage polarities.',
      },
      {
        id: 'hall-2',
        prompt: 'In what direction does Hall voltage develop relative to I and B?',
        options: ['Parallel to I', 'Parallel to B', 'Perpendicular to both I and B', 'Circularly around the battery'],
        correctIndex: 2,
        explanation: 'The cross product v × B pushes carriers perpendicular to both current flow and magnetic field.',
      },
    ],
  },
  differentiation_tangent: {
    discipline: 'mathematics',
    visualCaption: 'Interactive curve graph showing point (x₀, f(x₀)), live tangent line, slope triangle (Δy / Δx), and derivative readout.',
    simpleDefinition: 'Differentiation measures the exact instantaneous rate of change—visually, the slope of the tangent line touching a curve at a single point.',
    beginnerExplanation: 'Zoom far enough into any smooth curve and it looks like a straight line. The derivative f′(x) tells you how steep that straight tangent line is at any position x you choose.',
    btechNote: 'Defined by f′(x) = lim_{h→0} [f(x+h) − f(x)] / h. Positive slope indicates local increase, negative indicates decrease, and f′(x) = 0 locates stationary points for optimization and gradient descent.',
    stepByStepWorking: [
      'Pick a point x₀ on the curve y = f(x).',
      'Apply the derivative rule (e.g., d/dx [xⁿ] = n·xⁿ⁻¹ or Chain Rule).',
      'Evaluate f′(x₀) to find the exact slope m of the tangent line.',
      'Write the tangent line equation using y − f(x₀) = m(x − x₀).',
    ],
    keyTerms: [
      { term: 'Derivative f′(x)', meaning: 'Instantaneous rate of change or slope of the tangent at x.' },
      { term: 'Tangent Line', meaning: 'Straight line touching the curve locally with matching slope.' },
      { term: 'Secant Line', meaning: 'Line joining two points on a curve giving average rate of change.' },
    ],
    formulas: [
      { label: 'Limit Definition', expression: 'f′(x) = lim_{h→0} (f(x+h) − f(x)) / h' },
      { label: 'Power Rule', expression: 'd/dx (xⁿ) = n · xⁿ⁻¹' },
    ],
    diagramComponents: [
      { label: 'Curve f(x)', role: 'The plotted mathematical function whose steepness changes with x.' },
      { label: 'Tangent Line', role: 'Line matching the exact slope f′(x₀) at the movable point.' },
      { label: 'Slope Triangle (Δy / Δx)', role: 'Visual rise-over-run showing steepness and sign.' },
    ],
    realWorldApplications: [
      'Velocity and acceleration of vehicles and spacecraft.',
      'Training neural networks using gradient descent optimization.',
      'Minimizing cost or maximizing profit in economics and engineering.',
    ],
    workedExamples: {
      school: [{
        title: 'Slope of a Parabola',
        problem: 'For f(x) = x², what is the slope at x = 2?',
        steps: ['Power rule gives f′(x) = 2x.', 'Substitute x = 2: f′(2) = 4.'],
        answer: 'Slope m = 4 (line rises 4 units for every 1 unit right).',
      }],
      intermediate: [{
        title: 'Tangent Line Equation',
        problem: 'Find the tangent line to f(x) = x² at (2, 4).',
        steps: ['Slope m = f′(2) = 4.', 'y − 4 = 4(x − 2) → y = 4x − 4.'],
        answer: 'y = 4x − 4.',
      }],
      btech: [{
        title: 'Stationary Point Check',
        problem: 'Locate where f(x) = x³ − 2x has a horizontal tangent.',
        steps: ['Differentiate: f′(x) = 3x² − 2.', 'Set to 0: x² = 2/3 → x = ±√(2/3) ≈ ±0.82.'],
        answer: 'x ≈ ±0.82.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'diff-1',
        prompt: 'What does f′(x₀) = 0 mean geometrically on a smooth curve?',
        options: ['The curve vanishes', 'The tangent line is horizontal', 'The tangent line is vertical', 'The curve crosses the y-axis'],
        correctIndex: 1,
        explanation: 'A zero slope corresponds to a completely flat (horizontal) tangent line, often a local peak, valley, or inflection.',
      },
      {
        id: 'diff-2',
        prompt: 'What is the derivative of f(x) = x³?',
        options: ['x²', '3x', '3x²', 'x⁴ / 4'],
        correctIndex: 2,
        explanation: 'By the power rule, bring down 3 and subtract 1 from the exponent: 3x².',
      },
    ],
  },
  integration_area: {
    discipline: 'mathematics',
    visualCaption: 'Interactive definite integral plot with adjustable upper bound b and Riemann rectangle count n.',
    simpleDefinition: 'Integration adds up infinitely many tiny slices to find the exact accumulated quantity—visually, the signed area under a curve.',
    beginnerExplanation: 'Approximating a curved region with narrow vertical rectangles gets closer and closer to the true area as you make the rectangles thinner. The definite integral gives the exact answer when there are infinitely many slices.',
    btechNote: 'By the Fundamental Theorem of Calculus, ∫ₐᵇ f(x) dx = F(b) − F(a) where F′ = f. Riemann sums converge to this exact value as n → ∞, powering work integrals, probability CDFs, and signal energy.',
    stepByStepWorking: [
      'Split interval [a, b] into n equal sub-intervals of width Δx = (b − a) / n.',
      'Estimate total area by summing rectangle areas f(xᵢ)·Δx.',
      'Increase n to watch the Riemann error shrink toward zero.',
      'Compute exact integral using antiderivative F(b) − F(a).',
    ],
    keyTerms: [
      { term: 'Riemann Sum', meaning: 'Finite sum of rectangle areas approximating a definite integral.' },
      { term: 'Antiderivative F(x)', meaning: 'Function whose derivative equals f(x).' },
      { term: 'Limits of Integration', meaning: 'Start (a) and end (b) values bounding the shaded region.' },
    ],
    formulas: [
      { label: 'Definite Integral', expression: '∫ₐᵇ f(x) dx = F(b) − F(a)' },
      { label: 'Riemann Approximation', expression: 'A ≈ Σ f(xᵢ) · Δx ,  Δx = (b − a) / n' },
    ],
    diagramComponents: [
      { label: 'Shaded Area', role: 'Accumulated region bounded between the curve and the x-axis.' },
      { label: 'Riemann Rectangles', role: 'Discrete slices showing how numerical approximation improves with larger n.' },
      { label: 'Upper Bound b', role: 'Movable limit changing the total integrated interval.' },
    ],
    realWorldApplications: [
      'Finding total distance travelled from a speed–time graph.',
      'Calculating work done by a variable force in mechanical engineering.',
      'Computing area under probability density curves.',
    ],
    workedExamples: {
      school: [{
        title: 'Area Under y = x²',
        problem: 'Find the exact area under y = x² from x = 0 to x = 2.',
        steps: ['Antiderivative is x³ / 3.', 'Evaluate: 2³/3 − 0 = 8/3 ≈ 2.67.'],
        answer: '8/3 ≈ 2.67 square units.',
      }],
      intermediate: [{
        title: 'Definite Integral Value',
        problem: 'Evaluate ∫₀³ (x² + 1) dx.',
        steps: ['F(x) = x³/3 + x.', 'F(3) − F(0) = 9 + 3 − 0 = 12.'],
        answer: '12.',
      }],
      btech: [{
        title: 'Riemann Convergence',
        problem: 'For [0, 2] with n = 8 rectangles, what is Δx?',
        steps: ['Δx = (b − a) / n = (2 − 0) / 8.'],
        answer: 'Δx = 0.25.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'int-1',
        prompt: 'What happens to the Riemann sum approximation error as the number of rectangles n increases?',
        options: ['It doubles', 'It shrinks toward zero', 'It becomes negative', 'It stays constant'],
        correctIndex: 1,
        explanation: 'Thinner rectangles match the curved boundary more tightly, reducing approximation error.',
      },
      {
        id: 'int-2',
        prompt: 'Which antiderivative evaluates ∫ x² dx?',
        options: ['2x + C', 'x³/3 + C', 'x²/2 + C', '3x³ + C'],
        correctIndex: 1,
        explanation: 'Differentiating x³/3 returns x².',
      },
    ],
  },
  matrices_transform: {
    discipline: 'mathematics',
    visualCaption: 'Live 2×2 matrix transformation showing basis vectors î, ĵ, warped unit square, and determinant area scaling.',
    simpleDefinition: 'A matrix is a rectangular grid of numbers that stores linear equations or transforms space by stretching, rotating, shearing, or reflecting vectors.',
    beginnerExplanation: 'Think of the two columns of a 2×2 matrix as the new landing spots of the horizontal arrow (1, 0) and vertical arrow (0, 1). Once those two arrows move, the entire unit square smoothly follows them!',
    btechNote: 'Matrix A = [[a, b], [c, d]] maps unit square area 1 to |det(A)| = |ad − bc|. When det(A) = 0, space collapses onto a line or point and the matrix is singular (non-invertible).',
    stepByStepWorking: [
      'Read column 1 [a, c] as the transformed î basis vector.',
      'Read column 2 [b, d] as the transformed ĵ basis vector.',
      'Draw the parallelogram formed by the two new arrows.',
      'Calculate det(A) = ad − bc to measure area scale and orientation.',
    ],
    keyTerms: [
      { term: 'Determinant det(A)', meaning: 'Signed area scaling factor; 0 means space flattens (no inverse).' },
      { term: 'Basis Vectors (î, ĵ)', meaning: 'Standard unit arrows along x and y axes.' },
      { term: 'Singular Matrix', meaning: 'A square matrix with det(A) = 0 that cannot be inverted.' },
    ],
    formulas: [
      { label: 'Determinant (2×2)', expression: 'det([[a, b], [c, d]]) = ad − bc' },
      { label: 'Vector Transform', expression: 'A·[x, y]ᵀ = [ax + by, cx + dy]ᵀ' },
    ],
    diagramComponents: [
      { label: 'Transformed î (cyan)', role: 'Shows where unit vector (1, 0) lands.' },
      { label: 'Transformed ĵ (violet)', role: 'Shows where unit vector (0, 1) lands.' },
      { label: 'Shaded Parallelogram', role: 'Its area equals |det(A)| times the original unit square.' },
    ],
    realWorldApplications: [
      '3D graphics rotation, scaling, and camera projection in games.',
      'Neural network weight layers multiplying input feature vectors.',
      'Solving large circuits and structural engineering systems.',
    ],
    workedExamples: {
      school: [{
        title: 'Identity Matrix Effect',
        problem: 'What does A = [[1, 0], [0, 1]] do to a square?',
        steps: ['det(A) = 1×1 − 0×0 = 1.', 'Both î and ĵ stay in place.'],
        answer: 'No change — every point stays at its exact original position.',
      }],
      intermediate: [{
        title: 'Determinant Computation',
        problem: 'Find det([[3, 1], [0, 2]]).',
        steps: ['ad − bc = (3)(2) − (1)(0) = 6.'],
        answer: '6 (area becomes 6 times larger).',
      }],
      btech: [{
        title: 'Invertibility Test',
        problem: 'Is [[2, 4], [1, 2]] invertible?',
        steps: ['det = (2)(2) − (4)(1) = 0.', 'Zero determinant means columns are linearly dependent.'],
        answer: 'No — the matrix is singular and has no inverse.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'mat-1',
        prompt: 'What does det(A) = 0 tell you geometrically?',
        options: ['The shape doubles in area', 'Space squashes flat onto a line or point', 'The shape rotates 90°', 'Every vector gets longer'],
        correctIndex: 1,
        explanation: 'Zero determinant means the transformed parallelogram has zero area—so information is lost and A is non-invertible.',
      },
      {
        id: 'mat-2',
        prompt: 'For A = [[2, 0], [0, 3]], what is the area scaling factor?',
        options: ['5', '6', '2', '3'],
        correctIndex: 1,
        explanation: 'det(A) = 2×3 − 0×0 = 6.',
      },
    ],
  },
  trigonometry_unit_circle: {
    discipline: 'mathematics',
    visualCaption: 'Synchronized unit circle (radius 1) linked directly to cos(θ) and sin(θ) wave projections.',
    simpleDefinition: 'The unit circle (radius 1 centered at origin) defines cos(θ) as the x-coordinate and sin(θ) as the y-coordinate of a rotating point at angle θ.',
    beginnerExplanation: 'Watch the spinning radius hand like a clock pointing counter-clockwise. How high the tip climbs gives sin(θ), and how far left or right it leans gives cos(θ)—unrolling that height over time draws the smooth sine wave!',
    btechNote: 'Satisfies cos²θ + sin²θ = 1 (Pythagorean identity) and Euler’s formula e^(iθ) = cos θ + i sin θ, forming the basis of AC phasors and Fourier frequency analysis.',
    stepByStepWorking: [
      'Start at (1, 0) where θ = 0° (0 radians).',
      'Rotate counter-clockwise by angle θ along the circle of radius r = 1.',
      'Drop a vertical line to the x-axis: horizontal leg is cos(θ), vertical leg is sin(θ).',
      'Plot sin(θ) against θ to trace a smooth periodic wave.',
    ],
    keyTerms: [
      { term: 'Unit Circle', meaning: 'Circle of radius 1 centered at (0, 0) defining trig ratios for all angles.' },
      { term: 'Radian', meaning: 'Angle measure where a full turn 360° equals 2π radians.' },
      { term: 'Period', meaning: 'Length of one full wave cycle (360° or 2π for sin and cos).' },
    ],
    formulas: [
      { label: 'Pythagorean Identity', expression: 'sin²θ + cos²θ = 1' },
      { label: 'Tangent Ratio', expression: 'tan θ = sin θ / cos θ' },
    ],
    diagramComponents: [
      { label: 'Radius Vector (r = 1)', role: 'Rotating arm sweeping out angle θ counter-clockwise.' },
      { label: 'Vertical Projection', role: 'Equals sin(θ) and traces the wave on the right.' },
      { label: 'Horizontal Projection', role: 'Equals cos(θ) along the x-axis.' },
    ],
    realWorldApplications: [
      'Alternating current (AC) waveforms and audio synthesis.',
      'GPS navigation, astronomy, and robotic arm joint angles.',
      'Structural surveying and wave interference analysis.',
    ],
    workedExamples: {
      school: [{
        title: 'Coordinates at 90°',
        problem: 'What are (cos 90°, sin 90°) on the unit circle?',
        steps: ['At 90° the tip sits straight up at the top of the circle: (0, 1).'],
        answer: 'cos 90° = 0, sin 90° = 1.',
      }],
      intermediate: [{
        title: 'Converting Degrees to Radians',
        problem: 'Convert 120° to radians.',
        steps: ['Multiply by π / 180°: 120 × π / 180 = 2π / 3.'],
        answer: '2π / 3 radians.',
      }],
      btech: [{
        title: 'Identity Verification',
        problem: 'If sin θ = 0.6 in Quadrant II, find cos θ.',
        steps: ['cos²θ = 1 − 0.36 = 0.64 → |cos θ| = 0.8.', 'Quadrant II has negative x-coordinate.'],
        answer: 'cos θ = −0.8.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'trig-1',
        prompt: 'On the unit circle, which coordinate equals sin(θ)?',
        options: ['The x-coordinate', 'The y-coordinate', 'The radius length', 'The circle circumference'],
        correctIndex: 1,
        explanation: 'At radius 1, sin(θ) = opposite/hypotenuse = y / 1 = y.',
      },
      {
        id: 'trig-2',
        prompt: 'At θ = 180° (π rad), what is cos(θ)?',
        options: ['1', '0', '−1', '0.5'],
        correctIndex: 2,
        explanation: 'At 180° the point lies at (−1, 0), so cos(180°) = −1.',
      },
    ],
  },
  atomic_structure: {
    discipline: 'chemistry',
    visualCaption: 'Interactive Bohr atomic model showing nucleus (protons + neutrons), K/L/M electron shells, and valence shell.',
    simpleDefinition: 'An atom consists of a tiny, dense central nucleus of protons and neutrons surrounded by negatively charged electrons arranged in energy shells.',
    beginnerExplanation: 'Think of shells like seating rings around a stage: the innermost K-shell fills first (up to 2 electrons), then L (up to 8), then M (up to 8 for light elements). The outermost electrons decide how the atom bonds!',
    btechNote: 'Bohr quantized angular momentum explains discrete line spectra via ΔE = E_n₂ − E_n₁ = hν. In quantum mechanics, shells split into subshells (s, p, d, f) described by probability orbitals.',
    stepByStepWorking: [
      'Read atomic number Z to determine proton count (and neutral electron count).',
      'Fill inner K-shell first (max 2 electrons).',
      'Fill L-shell next (max 8 electrons), placing leftovers in the M-shell.',
      'Count electrons in the outermost shell—those are the valence electrons.',
    ],
    keyTerms: [
      { term: 'Atomic Number (Z)', meaning: 'Number of protons in the nucleus; defines the element.' },
      { term: 'Valence Electrons', meaning: 'Electrons in the outermost shell controlling chemical reactivity.' },
      { term: 'Energy Shell (K, L, M)', meaning: 'Quantized regions around the nucleus holding electrons.' },
    ],
    formulas: [
      { label: 'Max Electrons per Shell', expression: '2n²  (n = 1 → 2, n = 2 → 8, n = 3 → 18)' },
      { label: 'Mass Number', expression: 'A = Protons + Neutrons' },
    ],
    diagramComponents: [
      { label: 'Nucleus', role: 'Central core holding positively charged protons and neutral neutrons.' },
      { label: 'Concentric Shells (K, L, M)', role: 'Quantized energy levels containing orbiting electrons.' },
      { label: 'Valence Electron Ring', role: 'Outermost active ring participating in ionic or covalent bonding.' },
    ],
    realWorldApplications: [
      'Explaining periodic table trends and chemical reactivity.',
      'LED colours, neon signs, and spectroscopic analysis of stars.',
      'Semiconductor doping using valence electron counts (3 vs 5).',
    ],
    workedExamples: {
      school: [{
        title: 'Sodium Electron Configuration',
        problem: 'Sodium has atomic number Z = 11. How do electrons fill its shells?',
        steps: ['K-shell holds 2 → 9 left.', 'L-shell holds 8 → 1 left.', 'M-shell holds 1 valence electron.'],
        answer: '2, 8, 1 (1 valence electron).',
      }],
      intermediate: [{
        title: 'Predicting Ion Charge',
        problem: 'Oxygen has configuration 2, 6. What ion does it typically form?',
        steps: ['It needs 2 more electrons to reach a stable octet (8) in L-shell.'],
        answer: 'O²⁻ (oxide anion).',
      }],
      btech: [{
        title: 'Silicon Valence Electrons',
        problem: 'Silicon (Z = 14) has 2, 8, 4 configuration. Why is it key for semiconductors?',
        steps: ['4 valence electrons form a tetrahedral covalent crystal lattice.', 'Adding Group 13 or 15 dopants creates holes or free electrons.'],
        answer: '4 valence electrons allow controlled p-type and n-type doping.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'atom-1',
        prompt: 'What is the maximum number of electrons the first (K, n = 1) shell can hold?',
        options: ['1', '2', '8', '18'],
        correctIndex: 1,
        explanation: 'Using 2n² with n = 1 gives 2(1)² = 2 electrons.',
      },
      {
        id: 'atom-2',
        prompt: 'Which subatomic particle determines the chemical identity of an element?',
        options: ['Proton count (Z)', 'Neutron count', 'Total mass', 'Shell radius'],
        correctIndex: 0,
        explanation: 'The atomic number Z (number of protons) uniquely identifies every chemical element.',
      },
    ],
  },
  chemical_bonding: {
    discipline: 'chemistry',
    visualCaption: 'Interactive bonding model switching between Ionic electron transfer (NaCl), Polar Covalent (H₂O), and Double Covalent (O₂).',
    simpleDefinition: 'Chemical bonding is the force holding atoms together through electron transfer (ionic) or electron sharing (covalent) so each atom achieves a stable outer shell.',
    beginnerExplanation: 'Metals like sodium eagerly donate a spare outer electron, while non-metals like chlorine happily accept it—creating opposite charges that snap together. Two non-metals like hydrogen and oxygen instead share electrons like holding hands.',
    btechNote: 'Bond character tracks electronegativity difference Δχ: large Δχ produces ionic crystals stabilized by lattice energy; small Δχ produces directional covalent σ and π bonds governed by orbital overlap.',
    stepByStepWorking: [
      'Inspect valence electrons of each participating atom.',
      'Compare electronegativity: metal + non-metal favors transfer (ionic).',
      'Non-metal + non-metal shares electron pairs (covalent).',
      'Verify each atom attains a stable duet (H) or octet (8 valence electrons).',
    ],
    keyTerms: [
      { term: 'Ionic Bond', meaning: 'Electrostatic attraction between oppositely charged ions after electron transfer.' },
      { term: 'Covalent Bond', meaning: 'Shared electron pair(s) binding two non-metal atoms.' },
      { term: 'Octet Rule', meaning: 'Tendency of atoms to reach 8 valence electrons for stability.' },
    ],
    formulas: [
      { label: 'Ionic Transfer', expression: 'Na → Na⁺ + e⁻  ;  Cl + e⁻ → Cl⁻' },
      { label: 'Double Covalent Bond', expression: 'O=O  (4 shared electrons / 2 pairs)' },
    ],
    diagramComponents: [
      { label: 'Valence Dots', role: 'Outer electrons participating in transfer or shared pairs.' },
      { label: 'Charge Symbols (+ / −)', role: 'Formed after ionic transfer (Na⁺, Cl⁻).' },
      { label: 'Overlap Region', role: 'Shared electron cloud uniting covalently bonded atoms.' },
    ],
    realWorldApplications: [
      'Table salt (NaCl) crystal structure and melting behaviour.',
      'Water (H₂O) polarity allowing it to dissolve nutrients and support life.',
      'Polymers, pharmaceuticals, and silicon dioxide glass.',
    ],
    workedExamples: {
      school: [{
        title: 'Why Is O₂ a Double Bond?',
        problem: 'Each oxygen atom has 6 valence electrons. How many pairs must two oxygens share?',
        steps: ['Each needs 2 more electrons to reach 8.', 'Sharing 2 pairs gives each oxygen 4 own + 4 shared = 8.'],
        answer: '2 shared pairs (double covalent bond O=O).',
      }],
      intermediate: [{
        title: 'Bond Type Prediction',
        problem: 'Predict the bond in MgO vs CO₂.',
        steps: ['Mg (metal) + O (non-metal) → transfer → Ionic.', 'C + O (both non-metals) → sharing → Covalent.'],
        answer: 'MgO is ionic; CO₂ is covalent.',
      }],
      btech: [{
        title: 'Lattice vs Molecular Solids',
        problem: 'Why does NaCl melt at 801 °C while H₂O melts at 0 °C?',
        steps: ['NaCl has strong omnidirectional electrostatic lattice attraction.', 'Water molecules are held together by much weaker intermolecular hydrogen bonds.'],
        answer: 'Ionic lattice energy far exceeds intermolecular forces between covalent molecules.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'bond-1',
        prompt: 'What happens to valence electrons during ionic bond formation?',
        options: ['They are destroyed', 'They are transferred from one atom to another', 'They remain untouched', 'They fuse into neutrons'],
        correctIndex: 1,
        explanation: 'Ionic bonds form when electrons transfer from a metal to a non-metal, creating opposite ions that attract.',
      },
      {
        id: 'bond-2',
        prompt: 'How many shared electrons form a double covalent bond (like O=O)?',
        options: ['1', '2', '4', '8'],
        correctIndex: 2,
        explanation: 'Each shared pair has 2 electrons, so a double bond consists of 4 shared electrons.',
      },
    ],
  },
  electrolysis: {
    discipline: 'chemistry',
    visualCaption: 'Labeled electrolytic cell with power supply, anode (+), cathode (−), migrating ions, and live bubble/plating simulation.',
    simpleDefinition: 'Electrolysis uses direct electrical current to drive a non-spontaneous chemical reaction, splitting an electrolyte into new substances at its electrodes.',
    beginnerExplanation: 'When you dip two conducting rods connected to a battery into an ion-rich liquid, positive ions swim to the negative rod (cathode) and negative ions swim to the positive rod (anode)—releasing gas bubbles or plating pure metal!',
    btechNote: 'Faraday’s First Law states deposited mass m = Z·I·t = (M·I·t)/(n·F), where F = 96,485 C/mol. Oxidation always occurs at the anode and reduction at the cathode.',
    stepByStepWorking: [
      'Connect a DC power supply across two electrodes dipped in an aqueous or molten electrolyte.',
      'Positive cations migrate to the negative cathode and gain electrons (reduction).',
      'Negative anions migrate to the positive anode and lose electrons (oxidation).',
      'Observe products such as H₂/O₂ gas bubbles or solid copper plating.',
    ],
    keyTerms: [
      { term: 'Anode (+)', meaning: 'Positive electrode in electrolysis where oxidation (electron loss) occurs.' },
      { term: 'Cathode (−)', meaning: 'Negative electrode in electrolysis where reduction (electron gain) occurs.' },
      { term: 'Electrolyte', meaning: 'Conducting molten salt or ion solution carrying charge between electrodes.' },
    ],
    formulas: [
      { label: 'Faraday’s First Law', expression: 'm = (M · I · t) / (n · F)' },
      { label: 'Water Splitting', expression: '2H₂O(l) → 2H₂(g) + O₂(g)' },
    ],
    diagramComponents: [
      { label: 'Anode (+)', role: 'Attracts anions and collects released electrons (oxidation).' },
      { label: 'Cathode (−)', role: 'Attracts cations and supplies electrons (reduction).' },
      { label: 'Electrolyte Bath', role: 'Mobile ion solution closing the electrical circuit chemically.' },
    ],
    realWorldApplications: [
      'Electroplating jewellery, chrome car parts, and corrosion-resistant steel.',
      'Green hydrogen production by splitting water with renewable power.',
      'Industrial refining of pure copper and aluminium extraction.',
    ],
    workedExamples: {
      school: [{
        title: 'Gas Volume Ratio in Water Electrolysis',
        problem: 'In water electrolysis, which gas collects twice as much by volume?',
        steps: ['Equation: 2H₂O → 2H₂ + O₂.', 'Moles of H₂ : O₂ = 2 : 1.'],
        answer: 'Hydrogen (H₂) at the cathode collects twice the volume of Oxygen (O₂).',
      }],
      intermediate: [{
        title: 'Copper Plating Cathode Reaction',
        problem: 'Write the half-reaction depositing solid copper from CuSO₄.',
        steps: ['Cu²⁺ ions gain 2 electrons at the cathode.'],
        answer: 'Cu²⁺(aq) + 2e⁻ → Cu(s).',
      }],
      btech: [{
        title: 'Mass Deposited Estimate',
        problem: 'How much charge passes when 2 A flows for 10 minutes?',
        steps: ['Q = I · t = 2 A × 600 s = 1200 C.'],
        answer: '1200 Coulombs.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'elec-1',
        prompt: 'In an electrolytic cell, which reaction happens at the cathode (−)?',
        options: ['Reduction (gain of electrons)', 'Oxidation (loss of electrons)', 'No chemical change', 'Nuclear fission'],
        correctIndex: 0,
        explanation: 'Positive ions move to the cathode and gain electrons—reduction always occurs at the cathode.',
      },
      {
        id: 'elec-2',
        prompt: 'What type of power source is required for electrolysis?',
        options: ['No power source', 'Direct current (DC)', 'Magnetic field only', 'Static paper'],
        correctIndex: 1,
        explanation: 'DC keeps anode and cathode polarity fixed so ions migrate steadily in one direction.',
      },
    ],
  },
  data_structures: {
    discipline: 'computer_science',
    visualCaption: 'Interactive playground switching between Array, Stack (LIFO), Queue (FIFO), and Binary Tree node views.',
    simpleDefinition: 'Data structures organize and store values in memory so programs can read, insert, search, or remove data efficiently.',
    beginnerExplanation: 'Think of a Stack like a pile of plates (take the top one first), a Queue like a ticket line (first in, first served), an Array like numbered lockers side-by-side, and a Binary Tree like a branching family chart.',
    btechNote: 'Choosing the right structure governs asymptotic complexity: Array index lookup is O(1), Stack/Queue push/pop/enqueue/dequeue are O(1), while balanced BST search/insert runs in O(log n).',
    stepByStepWorking: [
      'Select a structure matching your access pattern (indexed, LIFO, FIFO, or hierarchical).',
      'Perform Push/Enqueue/Insert to watch pointers update in memory.',
      'Perform Pop/Dequeue to observe which element leaves first.',
      'Inspect index/root/top markers to verify invariant rules.',
    ],
    keyTerms: [
      { term: 'LIFO (Stack)', meaning: 'Last In, First Out — top item added is removed first.' },
      { term: 'FIFO (Queue)', meaning: 'First In, First Out — front item leaves first.' },
      { term: 'Root Node', meaning: 'Topmost parent node of a tree structure.' },
    ],
    formulas: [
      { label: 'Array Random Access', expression: 'Time = O(1) via base + index × size' },
      { label: 'Balanced BST Search', expression: 'Time = O(log n)' },
    ],
    diagramComponents: [
      { label: 'Memory Slots / Nodes', role: 'Boxes representing stored integer values and links.' },
      { label: 'Pointer Labels (top / front / rear)', role: 'Track active ends where insertions or removals occur.' },
    ],
    realWorldApplications: [
      'Browser back button and undo/redo history (Stacks).',
      'Printer job queues, web request buffers, and BFS traversal (Queues).',
      'Database indexes and file system directories (Trees).',
    ],
    workedExamples: {
      school: [{
        title: 'Stack Order Trace',
        problem: 'You push 10, then 20, then 30 onto an empty stack and pop once. What comes out?',
        steps: ['LIFO removes the most recently pushed value.'],
        answer: '30.',
      }],
      intermediate: [{
        title: 'Queue Order Trace',
        problem: 'Enqueue A, B, C then dequeue once. Which element remains at the front?',
        steps: ['FIFO removes A (oldest element).', 'Next in line is B.'],
        answer: 'B.',
      }],
      btech: [{
        title: 'Choosing Lookup Structure',
        problem: 'You need constant-time access by integer position. Which structure fits best?',
        steps: ['Contiguous memory arrays support direct address arithmetic.'],
        answer: 'Array — O(1) indexed access.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'ds-1',
        prompt: 'Which ordering rule governs a Queue?',
        options: ['LIFO (Last In, First Out)', 'FIFO (First In, First Out)', 'Random order', 'Sorted descending'],
        correctIndex: 1,
        explanation: 'A queue behaves like a waiting line: the first element added is the first removed.',
      },
      {
        id: 'ds-2',
        prompt: 'Which operation inserts an element onto the top of a Stack?',
        options: ['Enqueue', 'Push', 'Dequeue', 'Traverse'],
        correctIndex: 1,
        explanation: 'Stacks use Push (insert on top) and Pop (remove from top).',
      },
    ],
  },
  algorithm_sorting: {
    discipline: 'computer_science',
    visualCaption: 'Step-by-step guided sorting visualizer (Bubble Sort / Selection Sort) highlighting active comparisons and swaps.',
    simpleDefinition: 'A sorting algorithm arranges elements into a defined order (such as ascending numbers) using repeatable comparison and swap steps.',
    beginnerExplanation: 'Bubble Sort repeatedly compares side-by-side bars and swaps them if the left one is taller—so the tallest bar bubbles to the end on every pass. Selection Sort scans the remaining bars to pick the smallest one and places it right at the front.',
    btechNote: 'Both Bubble and Selection Sort take O(n²) worst-case time and O(1) auxiliary space. Selection Sort performs at most n − 1 swaps, while Bubble Sort can terminate early in O(n) on already sorted inputs with an optimized swapped flag.',
    stepByStepWorking: [
      'Start at pass 0 with an unsorted array of bars.',
      'Highlight the pair of indices currently being compared.',
      'Swap values when out of order (Bubble) or track minimum index (Selection).',
      'Repeat until all sorted positions lock into emerald green.',
    ],
    keyTerms: [
      { term: 'Comparison', meaning: 'Checking whether array[i] is greater or less than array[j].' },
      { term: 'Swap', meaning: 'Exchanging the positions of two elements in memory.' },
      { term: 'Time Complexity O(n²)', meaning: 'Step count grows roughly as the square of input size n.' },
    ],
    formulas: [
      { label: 'Bubble / Selection Worst Case', expression: 'Comparisons ≈ n(n − 1) / 2 = O(n²)' },
      { label: 'Space Complexity', expression: 'In-place = O(1) extra memory' },
    ],
    diagramComponents: [
      { label: 'Amber Highlight', role: 'Active pair of elements currently being compared.' },
      { label: 'Rose Highlight', role: 'Elements swapping positions.' },
      { label: 'Emerald Bars', role: 'Sorted elements locked in their final order.' },
    ],
    realWorldApplications: [
      'Sorting prices, ratings, and timestamps in e-commerce apps.',
      'Enabling fast O(log n) binary search on ordered records.',
      'Task priority ordering inside schedulers and spreadsheets.',
    ],
    workedExamples: {
      school: [{
        title: 'First Pass of Bubble Sort',
        problem: 'After one pass of Bubble Sort on [5, 2, 4, 1], where does 5 end up?',
        steps: ['5 swaps past 2 → [2,5,4,1]', '5 swaps past 4 → [2,4,5,1]', '5 swaps past 1 → [2,4,1,5].'],
        answer: 'At the very end (index 3).',
      }],
      intermediate: [{
        title: 'Comparison Count',
        problem: 'For n = 5 elements, how many total pair comparisons does Selection Sort run?',
        steps: ['n(n−1)/2 = 5×4 / 2 = 10.'],
        answer: '10 comparisons.',
      }],
      btech: [{
        title: 'Swap Efficiency',
        problem: 'When writes to memory are expensive, why prefer Selection Sort over Bubble Sort?',
        steps: ['Bubble Sort may swap on every comparison: O(n²) writes.', 'Selection Sort swaps at most once per pass: O(n) writes.'],
        answer: 'Selection Sort guarantees at most n − 1 swaps.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'sort-1',
        prompt: 'What is the worst-case time complexity of Bubble Sort?',
        options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
        correctIndex: 3,
        explanation: 'Nested loops compare pairs roughly n(n−1)/2 times, scaling quadratically as O(n²).',
      },
      {
        id: 'sort-2',
        prompt: 'Notice this guided visualizer performs deterministic steps. Does it execute arbitrary code?',
        options: ['Yes, arbitrary shell commands', 'No — it simulates algorithm steps deterministically'],
        correctIndex: 1,
        explanation: 'It runs a safe step-by-step deterministic trace to visualize comparisons and swaps clearly.',
      },
    ],
  },
  os_process_memory: {
    discipline: 'computer_science',
    visualCaption: 'Interactive Operating System diagram switching between 5-State Process Lifecycle and Process Memory Layout.',
    simpleDefinition: 'An Operating System manages running programs (processes) across CPU states and divides memory cleanly into Text/Code, Data, Heap, and Stack segments.',
    beginnerExplanation: 'When you open an app, it waits in the Ready line until the CPU runs it. If it waits for a file or click, it steps aside into Waiting so another app can use the CPU. Inside RAM, its code, variables, dynamic objects, and function calls each get their own neat floor.',
    btechNote: 'Context switches save CPU registers and PC into the Process Control Block (PCB). Stack grows downward for local call frames while Heap grows upward for dynamic allocations (malloc/new), isolated per process via virtual memory paging.',
    stepByStepWorking: [
      'Process is created (New) and admitted to the Ready queue.',
      'CPU scheduler dispatches it to Running state.',
      'On I/O request it moves to Waiting; on time-slice expiry it returns to Ready.',
      'On completion it enters Terminated and releases memory segments.',
    ],
    keyTerms: [
      { term: 'PCB (Process Control Block)', meaning: 'OS data structure saving process ID, state, and CPU registers.' },
      { term: 'Stack Segment', meaning: 'LIFO region holding function call frames and local variables.' },
      { term: 'Heap Segment', meaning: 'Dynamic memory area allocated at runtime.' },
    ],
    formulas: [
      { label: 'Virtual Address Translation', expression: 'Physical Addr = (Frame # × Page Size) + Offset' },
    ],
    diagramComponents: [
      { label: 'State Nodes', role: 'New, Ready, Running, Waiting, Terminated lifecycle states.' },
      { label: 'Memory Segments', role: 'Code/Text, Static Data, upward Heap, and downward Stack.' },
    ],
    realWorldApplications: [
      'Running dozens of browser tabs, music, and apps smoothly at once.',
      'Preventing a crashed app from corrupting another app’s memory.',
      'Managing cloud containers and server CPU scheduling.',
    ],
    workedExamples: {
      school: [{
        title: 'Why Go to Waiting State?',
        problem: 'A running music app waits for data from a slow USB drive. What state should it enter?',
        steps: ['It should not waste CPU cycles doing nothing.'],
        answer: 'Waiting (Blocked) state, freeing the CPU for other ready apps.',
      }],
      intermediate: [{
        title: 'Where Do Local Variables Live?',
        problem: 'Inside a function call, which memory segment stores local parameters?',
        steps: ['Call frames are pushed and popped as functions run.'],
        answer: 'The Stack segment.',
      }],
      btech: [{
        title: 'Stack vs Heap Growth',
        problem: 'Why do modern OS layouts place Stack and Heap growing toward each other?',
        steps: ['The free middle gap is shared flexibly between both regions until they meet.'],
        answer: 'Maximizes usable virtual address space without fixed premature limits.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'os-1',
        prompt: 'When a Running process’s time quantum expires (preemption), which state does it move to?',
        options: ['New', 'Ready', 'Terminated', 'Disk Cache'],
        correctIndex: 1,
        explanation: 'It still wants CPU time, so it returns to the Ready queue for its next turn.',
      },
      {
        id: 'os-2',
        prompt: 'Which memory segment holds dynamically allocated objects created at runtime?',
        options: ['Text / Code', 'Heap', 'BIOS', 'CPU Register'],
        correctIndex: 1,
        explanation: 'The Heap serves dynamic allocations requested during execution.',
      },
    ],
  },
  human_heart: {
    discipline: 'biology',
    visualCaption: 'Interactive anatomical diagram of the 4-chamber human heart with blood-flow filter and clickable vessels.',
    simpleDefinition: 'The human heart is a muscular four-chamber double pump that sends oxygen-poor blood to the lungs and oxygen-rich blood to the entire body.',
    beginnerExplanation: 'Think of two side-by-side pumps: the right side sends used (blue-coded) blood to the lungs to pick up fresh oxygen; the left side pumps that oxygen-rich (red-coded) blood strongly through the aorta to every organ.',
    btechNote: 'Double circulation prevents mixing of oxygenated and deoxygenated blood via the interventricular septum. The left ventricle wall is roughly 3× thicker than the right to maintain systemic arterial pressure (~120/80 mmHg).',
    stepByStepWorking: [
      'Vena cava delivers deoxygenated blood into the Right Atrium (RA).',
      'Right Ventricle (RV) pumps it through the Pulmonary Artery to the lungs.',
      'Oxygenated blood returns via Pulmonary Veins into the Left Atrium (LA).',
      'Left Ventricle (LV) pushes oxygenated blood out through the Aorta to the body.',
    ],
    keyTerms: [
      { term: 'Atria (RA / LA)', meaning: 'Upper receiving chambers accepting blood returning to the heart.' },
      { term: 'Ventricles (RV / LV)', meaning: 'Lower thick-walled pumping chambers sending blood out.' },
      { term: 'Aorta', meaning: 'Largest artery delivering oxygen-rich blood from LV to the body.' },
    ],
    formulas: [
      { label: 'Cardiac Output', expression: 'CO = Heart Rate × Stroke Volume (≈ 5 L/min at rest)' },
    ],
    diagramComponents: [
      { label: 'Right Side (blue)', role: 'Receives deoxygenated blood and sends it to lungs.' },
      { label: 'Left Side (red)', role: 'Thick muscular pump sending oxygenated blood to body via aorta.' },
      { label: 'Pulmonary Vessels', role: 'Only artery carrying deoxygenated blood and only vein carrying oxygenated blood.' },
    ],
    realWorldApplications: [
      'Interpreting blood pressure, pulse, and ECG monitoring in healthcare.',
      'Designing artificial heart valves and pacemakers.',
      'Understanding aerobic exercise training and cardiovascular health.',
    ],
    workedExamples: {
      school: [{
        title: 'Thickest Chamber',
        problem: 'Which of the four chambers has the thickest muscular wall and why?',
        steps: ['LV pumps blood all the way from head to toe, not just to nearby lungs.'],
        answer: 'Left Ventricle (LV).',
      }],
      intermediate: [{
        title: 'Pulmonary Artery Exception',
        problem: 'Why is the pulmonary artery unique among arteries?',
        steps: ['It carries blood away from the heart (artery) toward the lungs for oxygenation.'],
        answer: 'It carries deoxygenated blood.',
      }],
      btech: [{
        title: 'Cardiac Output Calculation',
        problem: 'At HR = 75 bpm and stroke volume = 70 mL, find cardiac output.',
        steps: ['75 × 70 = 5250 mL/min = 5.25 L/min.'],
        answer: '5.25 L/min.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'heart-1',
        prompt: 'Which chamber pumps oxygen-rich blood into the aorta?',
        options: ['Right Atrium', 'Right Ventricle', 'Left Atrium', 'Left Ventricle'],
        correctIndex: 3,
        explanation: 'The thick-walled left ventricle generates high pressure to pump oxygenated blood through the aorta.',
      },
      {
        id: 'heart-2',
        prompt: 'Where does the right ventricle send deoxygenated blood?',
        options: ['Brain directly', 'Lungs via the pulmonary artery', 'Liver', 'Left atrium directly'],
        correctIndex: 1,
        explanation: 'The right ventricle pumps oxygen-poor blood to the lungs to release CO₂ and absorb O₂.',
      },
    ],
  },
  photosynthesis: {
    discipline: 'biology',
    visualCaption: 'Interactive chloroplast diagram linking sunlight and CO₂ levels to light-dependent reactions and the Calvin cycle.',
    simpleDefinition: 'Photosynthesis is the process by which plants use sunlight, water, and carbon dioxide inside chloroplasts to produce glucose and release oxygen.',
    beginnerExplanation: 'Think of a leaf’s chloroplast as a solar kitchen: green chlorophyll catches sunlight in stacked thylakoid discs to split water (releasing O₂), and then the fluid stroma cooks CO₂ into sugar energy (glucose).',
    btechNote: 'Light reactions in thylakoid membranes drive Photosystems II & I, yielding ATP, NADPH, and O₂ via photolysis. The light-independent Calvin cycle in the stroma fixes CO₂ via RuBisCO into G3P/glucose.',
    stepByStepWorking: [
      'Chlorophyll inside thylakoids absorbs light energy (mostly red and blue).',
      'Water (H₂O) splits releasing O₂ gas and generating ATP + NADPH.',
      'ATP and NADPH power the Calvin cycle inside the stroma.',
      'Carbon dioxide (CO₂) is converted into glucose (C₆H₁₂O₆).',
    ],
    keyTerms: [
      { term: 'Chloroplast', meaning: 'Plant organelle containing chlorophyll where photosynthesis occurs.' },
      { term: 'Thylakoid / Grana', meaning: 'Stacked discs running the light-dependent reactions.' },
      { term: 'Stroma', meaning: 'Fluid interior running the Calvin cycle to build glucose.' },
    ],
    formulas: [
      { label: 'Balanced Equation', expression: '6CO₂ + 6H₂O + Light → C₆H₁₂O₆ + 6O₂' },
    ],
    diagramComponents: [
      { label: 'Thylakoid Stack', role: 'Captures light, splits water, emits O₂, builds ATP/NADPH.' },
      { label: 'Stroma & Calvin Cycle', role: 'Consumes CO₂ + ATP/NADPH to assemble glucose sugar.' },
    ],
    realWorldApplications: [
      'Supporting Earth’s oxygen supply and global food chains.',
      'Greenhouse light & CO₂ optimization for higher crop yields.',
      'Inspiring artificial photosynthesis and solar fuel research.',
    ],
    workedExamples: {
      school: [{
        title: 'Source of Released Oxygen',
        problem: 'Does the oxygen gas (O₂) plants release come from CO₂ or H₂O?',
        steps: ['Light splits water molecules (H₂O) during the light reaction.'],
        answer: 'Water (H₂O).',
      }],
      intermediate: [{
        title: 'Limiting Factor Reasoning',
        problem: 'If sunlight is very bright but CO₂ is near zero, what happens to glucose production?',
        steps: ['Without CO₂, the Calvin cycle has no carbon source to fix.'],
        answer: 'Glucose production stops—CO₂ becomes the limiting factor.',
      }],
      btech: [{
        title: 'ATP & NADPH Role',
        problem: 'Which molecules bridge the light reactions to the Calvin cycle?',
        steps: ['Chemical energy carriers generated in thylakoids travel into the stroma.'],
        answer: 'ATP and NADPH.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'photo-1',
        prompt: 'Where in the chloroplast does the Calvin cycle take place?',
        options: ['Stroma', 'Outer cell wall', 'Nucleus', 'Mitochondria'],
        correctIndex: 0,
        explanation: 'The fluid stroma houses the enzymes (like RuBisCO) that fix CO₂ into sugar.',
      },
      {
        id: 'photo-2',
        prompt: 'Which gas is released as a byproduct of photosynthesis?',
        options: ['Nitrogen', 'Carbon monoxide', 'Oxygen (O₂)', 'Methane'],
        correctIndex: 2,
        explanation: 'Splitting water releases oxygen gas (O₂).',
      },
    ],
  },
  cell_structure: {
    discipline: 'biology',
    visualCaption: 'Interactive Animal vs Plant cell diagram with clickable organelles and functional explanations.',
    simpleDefinition: 'The cell is the basic structural and functional unit of life, containing specialized compartments (organelles) that perform distinct survival jobs.',
    beginnerExplanation: 'Compare a cell to a busy mini-city: the nucleus is City Hall holding DNA instructions, mitochondria are power plants, ribosomes build protein products, and the cell membrane acts as security controlling what enters or leaves.',
    btechNote: 'Eukaryotic cells feature membrane-bound compartmentalization allowing incompatible biochemical reactions to run concurrently. Plant cells additionally possess a rigid cellulose cell wall, central vacuole for turgor pressure, and photosynthetic chloroplasts.',
    stepByStepWorking: [
      'Toggle between Animal Cell and Plant Cell views.',
      'Click any organelle to inspect its name, structure, and role.',
      'Compare shared organelles (nucleus, mitochondria, ER) vs plant-only structures (cell wall, chloroplast).',
    ],
    keyTerms: [
      { term: 'Nucleus', meaning: 'Control centre storing genetic DNA instructions.' },
      { term: 'Mitochondria', meaning: 'Powerhouse generating usable cellular energy (ATP).' },
      { term: 'Chloroplast (Plant only)', meaning: 'Site of photosynthesis capturing sunlight into sugar.' },
    ],
    formulas: [
      { label: 'Cellular Respiration', expression: 'C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + ATP' },
    ],
    diagramComponents: [
      { label: 'Cell Membrane / Wall', role: 'Controls entry/exit; rigid cellulose wall supports plant cells.' },
      { label: 'Nucleus', role: 'Stores DNA and coordinates growth and protein synthesis.' },
      { label: 'Mitochondria & Ribosomes', role: 'Produce ATP energy and assemble proteins respectively.' },
    ],
    realWorldApplications: [
      'Understanding diseases caused by organelle dysfunction.',
      'Biotechnology, vaccine production, and genetic engineering.',
      'Plant physiology and agricultural resilience.',
    ],
    workedExamples: {
      school: [{
        title: 'Plant vs Animal Cell',
        problem: 'Name two structures found in a plant cell but NOT in an animal cell.',
        steps: ['Plants need rigid support and sunlight food-making.'],
        answer: 'Cell wall and chloroplasts (plus a large central vacuole).',
      }],
      intermediate: [{
        title: 'Why Muscle Cells Have Extra Mitochondria',
        problem: 'Why do heart and muscle cells pack thousands of mitochondria?',
        steps: ['Continuous contraction demands huge amounts of ATP.'],
        answer: 'To supply steady ATP energy via cellular respiration.',
      }],
      btech: [{
        title: 'Rough vs Smooth ER',
        problem: 'How does Rough Endoplasmic Reticulum differ from Smooth ER?',
        steps: ['Rough ER is studded with ribosomes for protein folding; Smooth ER synthesizes lipids.'],
        answer: 'Rough ER handles secretory/membrane proteins; Smooth ER handles lipids and detoxification.',
      }],
    },
    selfCheckQuestions: [
      {
        id: 'cell-1',
        prompt: 'Which organelle is responsible for producing most of the cell’s ATP energy?',
        options: ['Ribosome', 'Mitochondria', 'Cell wall', 'Vacuole'],
        correctIndex: 1,
        explanation: 'Mitochondria perform aerobic cellular respiration to generate ATP.',
      },
      {
        id: 'cell-2',
        prompt: 'Which rigid outer layer is present in plant cells but absent in animal cells?',
        options: ['Cell membrane', 'Cytoplasm', 'Cell wall', 'Nucleus'],
        correctIndex: 2,
        explanation: 'Plant cells have a cellulose cell wall outside their membrane for structural rigidity.',
      },
    ],
  },
};

export function buildCuratedVisual(params: {
  cacheKey: string;
  topicTitle: string;
  subject: string;
  unit: string;
  language: 'en' | 'te' | 'hi';
  educationLevel: EducationLevel;
  simulationId: TopicExplorerSimulationId;
}): TopicVisualContent {
  const spec = CURATED_LIBRARY[params.simulationId];
  const tier = levelTier(params.educationLevel);
  return {
    cacheKey: params.cacheKey,
    topicTitle: params.topicTitle,
    subject: params.subject,
    unit: params.unit,
    language: params.language,
    educationLevel: params.educationLevel,
    discipline: spec.discipline,
    simulationId: params.simulationId,
    source: 'interactive_curated',
    translationStatus: params.language === 'en' ? 'verified' : 'english_fallback',
    visualCaption: spec.visualCaption,
    simpleDefinition: spec.simpleDefinition,
    beginnerExplanation: tier === 'btech' ? `${spec.beginnerExplanation} ${spec.btechNote}` : spec.beginnerExplanation,
    stepByStepWorking: spec.stepByStepWorking,
    keyTerms: spec.keyTerms,
    formulas: spec.formulas,
    diagramComponents: spec.diagramComponents,
    realWorldApplications: spec.realWorldApplications,
    workedExamples: spec.workedExamples[tier],
    selfCheckQuestions: spec.selfCheckQuestions,
    generatedAt: new Date().toISOString(),
  };
}

function buildHonestFallbackVisual(params: {
  cacheKey: string;
  topicTitle: string;
  subject: string;
  unit: string;
  subtopics: string[];
  language: 'en' | 'te' | 'hi';
  educationLevel: EducationLevel;
}): TopicVisualContent {
  const discipline = inferDiscipline(params.subject, params.topicTitle);
  const ambiguous = isTopicAmbiguous(params.topicTitle);
  const sub = params.subtopics.filter((s) => s.trim().length > 0);
  const schematicNodes =
    sub.length > 0
      ? sub.slice(0, 5).map((s, idx) => ({
          title: s,
          detail: `Part ${idx + 1} from your confirmed syllabus under ${params.topicTitle}.`,
        }))
      : [
          { title: 'Core Definition', detail: `Identify what ${params.topicTitle} means inside ${params.subject}.` },
          { title: 'Key Mechanism / Idea', detail: `Break ${params.topicTitle} into its main steps or rules.` },
          { title: 'Example / Evidence', detail: 'Apply the idea to one worked question or real-world case.' },
          { title: 'Quick Check', detail: 'Test recall with a readiness assessment or mentor question.' },
        ];

  return {
    cacheKey: params.cacheKey,
    topicTitle: params.topicTitle,
    subject: params.subject,
    unit: params.unit,
    language: params.language,
    educationLevel: params.educationLevel,
    discipline,
    simulationId: null,
    source: 'structured_fallback',
    translationStatus: params.language === 'en' ? 'verified' : 'english_fallback',
    visualCaption: `Structured concept outline generated from your syllabus entry “${params.topicTitle}”. No unrelated stock image or invented scientific diagram was substituted.`,
    simpleDefinition: ambiguous
      ? `The syllabus entry “${params.topicTitle}” is too short or general to generate an accurate concept diagram. Please clarify the exact topic name in your syllabus editor.`
      : `${params.topicTitle} is part of ${params.unit || params.subject} in your confirmed syllabus. Connect an AI visual explanation or open the AI Mentor to explore detailed examples tailored to ${params.educationLevel}.`,
    beginnerExplanation:
      sub.length > 0
        ? `Your syllabus lists these subtopics under ${params.topicTitle}: ${sub.join(', ')}. Study each block sequentially in the concept map above and check your understanding with the AI Mentor or a targeted assessment.`
        : `This custom topic does not yet have a dedicated built-in interactive simulation. ESCORE avoids inventing diagrams or mixing in unrelated subjects—use the concept outline, ask the AI Mentor for worked examples, or take a readiness check.`,
    stepByStepWorking: schematicNodes.map((n, i) => `Step ${i + 1}: ${n.title} — ${n.detail}`),
    keyTerms: [
      { term: params.topicTitle, meaning: `Confirmed topic inside ${params.subject} (${params.unit || 'Syllabus'}).` },
      ...(sub.slice(0, 3).map((s) => ({ term: s, meaning: 'Subtopic listed in your uploaded syllabus.' }))),
    ],
    formulas: [],
    diagramComponents: schematicNodes.map((n) => ({ label: n.title, role: n.detail })),
    realWorldApplications: [
      `Connects directly to ${params.unit || params.subject} coursework and exam preparation.`,
    ],
    workedExamples: [],
    selfCheckQuestions: [],
    schematicNodes,
    needsClarification: ambiguous,
    clarificationPrompt: ambiguous
      ? 'This topic title looks incomplete or unclear. Edit it in your syllabus so ESCORE can show the right visual and explanation.'
      : null,
    generatedAt: new Date().toISOString(),
  };
}

export async function generateOrFetchTopicVisual(params: {
  topicTitle: string;
  subject: string;
  unit: string;
  subtopics: string[];
  language: 'en' | 'te' | 'hi';
  educationLevel: EducationLevel;
  cacheKey: string;
}): Promise<TopicVisualContent> {
  // 1. Ambiguous topic check
  if (isTopicAmbiguous(params.topicTitle)) {
    return buildHonestFallbackVisual(params);
  }

  // 2. Try curated interactive simulation match first
  const matched = matchTopicSimulation(params.topicTitle, params.subject);
  if (matched) {
    // If non-English and Gemini is configured, optionally enhance translated text while keeping the interactive simulation
    const base = buildCuratedVisual({
      cacheKey: params.cacheKey,
      topicTitle: params.topicTitle,
      subject: params.subject,
      unit: params.unit,
      language: params.language,
      educationLevel: params.educationLevel,
      simulationId: matched.simulationId,
    });
    if (params.language !== 'en') {
      const ai = getGeminiClient();
      if (ai) {
        try {
          const translated = await generateTranslatedFieldsWithGemini(ai, base, params.language);
          if (translated) return { ...base, ...translated, translationStatus: 'ai_generated', simulationId: matched.simulationId };
        } catch {
          // Fall back gracefully to verified English explanation
        }
      }
    }
    return base;
  }

  // 3. Custom syllabus topic: use Gemini (gemini-helium) if available to produce an accurate schematic + explanation
  const ai = getGeminiClient();
  if (!ai) {
    return buildHonestFallbackVisual(params);
  }

  try {
    const langLabel = params.language === 'te' ? 'Telugu (తెలుగు)' : params.language === 'hi' ? 'Hindi (हिन्दी)' : 'English';
    const prompt = [
      `Create an accurate educational visual topic guide strictly for the student's confirmed syllabus topic below.`,
      `Topic: "${params.topicTitle}"`,
      `Subject: "${params.subject}"`,
      `Unit: "${params.unit || 'General'}"`,
      params.subtopics.length > 0 ? `Subtopics: ${params.subtopics.join(', ')}` : '',
      `Education Level: ${params.educationLevel}`,
      `Output Language: ${langLabel} (preserve standard math formulas, symbols, and programming syntax verbatim; include English technical terms in parentheses when language is Telugu or Hindi).`,
      `Rules:`,
      `- Never invent fake scientific formulas if none apply (return empty formulas array for humanities/non-formula topics).`,
      `- Provide 4 clear schematicNodes representing the real conceptual flow/parts of THIS exact topic.`,
      `- Adapt language complexity to ${params.educationLevel}.`,
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              visualCaption: { type: 'string' },
              simpleDefinition: { type: 'string' },
              beginnerExplanation: { type: 'string' },
              stepByStepWorking: { type: 'array', items: { type: 'string' } },
              keyTerms: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    term: { type: 'string' },
                    meaning: { type: 'string' },
                  },
                  required: ['term', 'meaning'],
                },
              },
              formulas: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    expression: { type: 'string' },
                  },
                  required: ['label', 'expression'],
                },
              },
              diagramComponents: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    role: { type: 'string' },
                  },
                  required: ['label', 'role'],
                },
              },
              schematicNodes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    detail: { type: 'string' },
                  },
                  required: ['title', 'detail'],
                },
              },
              realWorldApplications: { type: 'array', items: { type: 'string' } },
              workedExamples: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    problem: { type: 'string' },
                    steps: { type: 'array', items: { type: 'string' } },
                    answer: { type: 'string' },
                  },
                  required: ['title', 'problem', 'steps', 'answer'],
                },
              },
              selfCheckQuestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    prompt: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    correctIndex: { type: 'integer' },
                    explanation: { type: 'string' },
                  },
                  required: ['prompt', 'options', 'correctIndex', 'explanation'],
                },
              },
            },
            required: [
              'visualCaption',
              'simpleDefinition',
              'beginnerExplanation',
              'stepByStepWorking',
              'keyTerms',
              'formulas',
              'diagramComponents',
              'schematicNodes',
              'realWorldApplications',
              'workedExamples',
              'selfCheckQuestions',
            ],
          },
        },
      }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Visual generation timed out')), 18000)),
    ]);

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return buildHonestFallbackVisual(params);
    }
    const parsed = JSON.parse(raw) as Partial<TopicVisualContent>;
    return {
      cacheKey: params.cacheKey,
      topicTitle: params.topicTitle,
      subject: params.subject,
      unit: params.unit,
      language: params.language,
      educationLevel: params.educationLevel,
      discipline: inferDiscipline(params.subject, params.topicTitle),
      simulationId: null,
      source: 'gemini_cached',
      translationStatus: 'ai_generated',
      visualCaption: parsed.visualCaption ?? `${params.topicTitle} conceptual diagram`,
      simpleDefinition: parsed.simpleDefinition ?? '',
      beginnerExplanation: parsed.beginnerExplanation ?? '',
      stepByStepWorking: Array.isArray(parsed.stepByStepWorking) ? parsed.stepByStepWorking : [],
      keyTerms: Array.isArray(parsed.keyTerms) ? parsed.keyTerms : [],
      formulas: Array.isArray(parsed.formulas) ? parsed.formulas : [],
      diagramComponents: Array.isArray(parsed.diagramComponents) ? parsed.diagramComponents : [],
      schematicNodes: Array.isArray(parsed.schematicNodes) ? parsed.schematicNodes.slice(0, 6) : [],
      realWorldApplications: Array.isArray(parsed.realWorldApplications) ? parsed.realWorldApplications : [],
      workedExamples: Array.isArray(parsed.workedExamples) ? parsed.workedExamples.slice(0, 3) : [],
      selfCheckQuestions: Array.isArray(parsed.selfCheckQuestions)
        ? parsed.selfCheckQuestions.slice(0, 3).map((q, idx) => ({
            id: `ai-check-${idx}`,
            prompt: q.prompt,
            options: Array.isArray(q.options) ? q.options : [],
            correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
            explanation: q.explanation,
          }))
        : [],
      generatedAt: new Date().toISOString(),
    };
  } catch {
    return buildHonestFallbackVisual(params);
  }
}

async function generateTranslatedFieldsWithGemini(
  ai: GoogleGenAI,
  base: TopicVisualContent,
  language: 'te' | 'hi',
): Promise<Partial<TopicVisualContent> | null> {
  const langLabel = language === 'te' ? 'Telugu (తెలుగు)' : 'Hindi (हिन्दी)';
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: [
      `Translate the following educational topic fields naturally into ${langLabel}.`,
      `Keep all mathematical formulas, symbols, and English technical keywords in parentheses where helpful.`,
      JSON.stringify({
        visualCaption: base.visualCaption,
        simpleDefinition: base.simpleDefinition,
        beginnerExplanation: base.beginnerExplanation,
        stepByStepWorking: base.stepByStepWorking,
        realWorldApplications: base.realWorldApplications,
      }),
    ].join('\n'),
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          visualCaption: { type: 'string' },
          simpleDefinition: { type: 'string' },
          beginnerExplanation: { type: 'string' },
          stepByStepWorking: { type: 'array', items: { type: 'string' } },
          realWorldApplications: { type: 'array', items: { type: 'string' } },
        },
        required: ['visualCaption', 'simpleDefinition', 'beginnerExplanation', 'stepByStepWorking', 'realWorldApplications'],
      },
    },
  });
  const text = interaction.output_text?.trim();
  if (!text) return null;
  return JSON.parse(text) as Partial<TopicVisualContent>;
}
