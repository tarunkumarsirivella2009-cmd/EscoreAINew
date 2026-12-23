import type { TopicExplorerSimulationId } from '../../types/escore.ts';
import {
  FiberOpticsSim,
  HallEffectSim,
  SemiconductorPnSim,
  TotalInternalReflectionSim,
} from './PhysicsSimulations.tsx';
import {
  DifferentiationTangentSim,
  IntegrationAreaSim,
  MatricesTransformSim,
  TrigonometryUnitCircleSim,
} from './MathSimulations.tsx';
import {
  AtomicStructureSim,
  ChemicalBondingSim,
  ElectrolysisSim,
} from './ChemistrySimulations.tsx';
import {
  AlgorithmSortingSim,
  DataStructuresSim,
  OsProcessMemorySim,
} from './ComputerScienceSimulations.tsx';
import {
  CellStructureSim,
  HumanHeartSim,
  PhotosynthesisSim,
} from './BiologySimulations.tsx';

export function SimulationRenderer({ simulationId }: { simulationId: TopicExplorerSimulationId }) {
  switch (simulationId) {
    case 'total_internal_reflection':
      return <TotalInternalReflectionSim />;
    case 'fiber_optics':
      return <FiberOpticsSim />;
    case 'semiconductor_pn':
      return <SemiconductorPnSim />;
    case 'hall_effect':
      return <HallEffectSim />;
    case 'differentiation_tangent':
      return <DifferentiationTangentSim />;
    case 'integration_area':
      return <IntegrationAreaSim />;
    case 'matrices_transform':
      return <MatricesTransformSim />;
    case 'trigonometry_unit_circle':
      return <TrigonometryUnitCircleSim />;
    case 'atomic_structure':
      return <AtomicStructureSim />;
    case 'chemical_bonding':
      return <ChemicalBondingSim />;
    case 'electrolysis':
      return <ElectrolysisSim />;
    case 'data_structures':
      return <DataStructuresSim />;
    case 'algorithm_sorting':
      return <AlgorithmSortingSim />;
    case 'os_process_memory':
      return <OsProcessMemorySim />;
    case 'human_heart':
      return <HumanHeartSim />;
    case 'photosynthesis':
      return <PhotosynthesisSim />;
    case 'cell_structure':
      return <CellStructureSim />;
  }
}

export function CustomTopicSchematic({
  topicTitle,
  subject,
  nodes,
}: {
  topicTitle: string;
  subject: string;
  nodes: Array<{ title: string; detail: string }>;
}) {
  const safeNodes = nodes.slice(0, 5);
  const cols = Math.min(3, Math.max(1, safeNodes.length));
  const boxW = 152;
  const boxH = 82;
  const gapX = 24;
  const gapY = 34;
  const startX = (520 - (cols * boxW + (cols - 1) * gapX)) / 2;
  const rows = Math.ceil(safeNodes.length / cols);
  const height = Math.max(190, 68 + rows * boxH + (rows - 1) * gapY + 26);

  return (
    <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
      <svg viewBox={`0 0 520 ${height}`} className="w-full h-auto block" role="img" aria-label={`Concept flow schematic for ${topicTitle}`}>
        <defs>
          <marker id="sch-arr" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" fill="#22d3ee" />
          </marker>
        </defs>
        <text x="20" y="28" fill="#67e8f9" fontSize="11.5" fontWeight="700">
          {subject.toUpperCase()} · {topicTitle.slice(0, 44)}
        </text>
        <text x="20" y="45" fill="#94a3b8" fontSize="9.8">
          Structured concept flow (from your syllabus entry)
        </text>
        {safeNodes.map((node, idx) => {
          const row = Math.floor(idx / cols);
          const col = idx % cols;
          const x = startX + col * (boxW + gapX);
          const y = 64 + row * (boxH + gapY);
          const next = safeNodes[idx + 1];
          const nextRow = Math.floor((idx + 1) / cols);
          const nextCol = (idx + 1) % cols;
          const nx = startX + nextCol * (boxW + gapX);
          const ny = 64 + nextRow * (boxH + gapY);

          return (
            <g key={idx}>
              {next && row === nextRow && (
                <line x1={x + boxW} y1={y + boxH / 2} x2={nx - 3} y2={ny + boxH / 2} stroke="#22d3ee" strokeWidth="1.8" markerEnd="url(#sch-arr)" />
              )}
              <rect x={x} y={y} width={boxW} height={boxH} rx="10" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.5" />
              <text x={x + 12} y={y + 20} fill="#22d3ee" fontSize="9.5" fontWeight="700">STEP {idx + 1}</text>
              <text x={x + 12} y={y + 39} fill="#f8fafc" fontSize="11" fontWeight="700">
                {node.title.length > 20 ? `${node.title.slice(0, 19)}…` : node.title}
              </text>
              <text x={x + 12} y={y + 57} fill="#94a3b8" fontSize="9">
                {node.detail.length > 26 ? `${node.detail.slice(0, 25)}…` : node.detail}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
