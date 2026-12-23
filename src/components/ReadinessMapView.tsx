import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Beaker,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  Compass,
  Edit3,
  FileArchive,
  LayoutList,
  Link2,
  Map as MapIcon,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ConfirmedSyllabusMap,
  DashboardPayload,
  PrerequisiteLink,
  ReadinessState,
  SyllabusTopicNode,
} from '../types/escore.ts';
import { api } from '../lib/api.ts';
import { t, type AppLanguage } from '../lib/i18n.ts';
import { SyllabusUploadWizard } from './SyllabusUploadWizard.tsx';
import { VisualTopicExplorerView } from './VisualTopicExplorerView.tsx';

interface ReadinessMapViewProps {
  data: DashboardPayload;
  lang: AppLanguage;
  bilingual: boolean;
  initialWizardMode?: 'file' | 'paste' | 'manual' | null;
  onClearWizardMode?: () => void;
  onDataChanged: () => Promise<void>;
  onOpenLesson: (topicId: string) => void;
  onOpenLab: (labId: string) => void;
  onStartTopicTest: (subject: string, topicId: string) => void;
  onStartPractice: (subject: string, topicId: string) => void;
  onNavigate?: (tab: string) => void;
}

const STATE_STYLE: Record<ReadinessState, { card: string; dot: string; text: string }> = {
  demonstrated_mastery: {
    card: 'border-emerald-400 dark:border-emerald-700 bg-emerald-50/75 dark:bg-emerald-950/35',
    dot: 'bg-emerald-600',
    text: 'text-emerald-800 dark:text-emerald-300',
  },
  needs_practice: {
    card: 'border-rose-400 dark:border-rose-700 bg-rose-50/75 dark:bg-rose-950/35',
    dot: 'bg-rose-600',
    text: 'text-rose-800 dark:text-rose-300',
  },
  student_reported_difficulty: {
    card: 'border-sky-400 dark:border-sky-700 bg-sky-50/75 dark:bg-sky-950/35',
    dot: 'bg-sky-600',
    text: 'text-sky-800 dark:text-sky-300',
  },
  currently_learning: {
    card: 'border-blue-400 dark:border-blue-700 bg-blue-50/75 dark:bg-blue-950/35',
    dot: 'bg-blue-600',
    text: 'text-blue-800 dark:text-blue-300',
  },
  insufficient_evidence: {
    card: 'border-amber-400 dark:border-amber-700 bg-amber-50/75 dark:bg-amber-950/35',
    dot: 'bg-amber-500',
    text: 'text-amber-800 dark:text-amber-300',
  },
  not_yet_assessed: {
    card: 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900',
    dot: 'bg-slate-400',
    text: 'text-slate-600 dark:text-slate-300',
  },
  upcoming_topic: {
    card: 'border-violet-300 dark:border-violet-800 bg-violet-50/60 dark:bg-violet-950/25',
    dot: 'bg-violet-500',
    text: 'text-violet-800 dark:text-violet-300',
  },
};

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function ReadinessMapView({
  data,
  lang,
  bilingual,
  initialWizardMode = null,
  onClearWizardMode,
  onDataChanged,
  onOpenLesson,
  onOpenLab,
  onStartTopicTest,
  onStartPractice,
  onNavigate,
}: ReadinessMapViewProps) {
  const confirmedMaps = useMemo(() => data.confirmedSyllabuses ?? [], [data.confirmedSyllabuses]);
  const uploads = useMemo(() => data.syllabusUploads ?? [], [data.syllabusUploads]);
  const readinessByMapId = useMemo(
    () => new Map((data.studentReadinessMaps ?? []).map((rm) => [rm.mapId, rm])),
    [data.studentReadinessMaps],
  );

  const [showWizard, setShowWizard] = useState(Boolean(initialWizardMode));
  const [wizardInitialTab, setWizardInitialTab] = useState<'file' | 'paste' | 'manual'>(initialWizardMode ?? 'file');
  const [activeMapId, setActiveMapId] = useState<string>(confirmedMaps[0]?.id ?? '');
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [zoom, setZoom] = useState(1);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('');
  const [exploringNodeId, setExploringNodeId] = useState<string | null>(null);
  const mapScrollRef = useRef<HTMLDivElement | null>(null);
  const savedScrollTopRef = useRef<number>(0);
  const [dismissedSuggestions, setDismissedSuggestions] = useState<Record<string, boolean>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Edit chapters mode
  const [editingChapters, setEditingChapters] = useState(false);
  const [draftTopics, setDraftTopics] = useState<SyllabusTopicNode[]>([]);
  const [savingTopics, setSavingTopics] = useState(false);

  // Delete dialog
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [showUploadsPanel, setShowUploadsPanel] = useState(false);

  // Add/edit prerequisite inside inspector
  const [addPrereqOpen, setAddPrereqOpen] = useState(false);
  const [prereqFrom, setPrereqFrom] = useState('');
  const [prereqExternal, setPrereqExternal] = useState(false);
  const [prereqReason, setPrereqReason] = useState('');
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [editingLinkLabel, setEditingLinkLabel] = useState('');

  useEffect(() => {
    if (initialWizardMode) {
      setWizardInitialTab(initialWizardMode);
      setShowWizard(true);
      onClearWizardMode?.();
    }
  }, [initialWizardMode, onClearWizardMode]);

  useEffect(() => {
    if (!confirmedMaps.some((m) => m.id === activeMapId)) {
      setActiveMapId(confirmedMaps[0]?.id ?? '');
    }
  }, [confirmedMaps, activeMapId]);

  const activeMap: ConfirmedSyllabusMap | null =
    confirmedMaps.find((m) => m.id === activeMapId) ?? confirmedMaps[0] ?? null;

  useEffect(() => {
    if (activeMap && !activeMap.topics.some((n) => n.id === selectedNodeId)) {
      setSelectedNodeId(activeMap.topics[0]?.id ?? '');
    }
  }, [activeMap, selectedNodeId]);

  const readinessPayload = activeMap ? readinessByMapId.get(activeMap.id) : undefined;
  const topicStates = readinessPayload?.topicStates ?? {};
  const orderedTopics = useMemo(
    () => (activeMap ? [...activeMap.topics].sort((a, b) => a.order - b.order) : []),
    [activeMap],
  );
  const selectedNode = orderedTopics.find((n) => n.id === selectedNodeId) ?? orderedTopics[0] ?? null;
  const selectedState = selectedNode ? topicStates[selectedNode.id] : undefined;

  const activeLinks = useMemo(
    () => (activeMap ? activeMap.prerequisiteLinks.filter((l) => l.status !== 'rejected') : []),
    [activeMap],
  );

  // SVG Layout coordinates (3 nodes per row, generous spacing)
  const COLS = 3;
  const NODE_W = 200;
  const NODE_H = 104;
  const GAP_X = 64;
  const GAP_Y = 82;
  const PAD_X = 36;
  const PAD_Y = 44;

  const layout = useMemo(() => {
    const positions = new Map<string, { x: number; y: number; row: number; col: number }>();
    orderedTopics.forEach((node, idx) => {
      const row = Math.floor(idx / COLS);
      const col = idx % COLS;
      positions.set(node.id, {
        x: PAD_X + col * (NODE_W + GAP_X),
        y: PAD_Y + row * (NODE_H + GAP_Y),
        row,
        col,
      });
    });
    const rows = Math.max(1, Math.ceil(orderedTopics.length / COLS));
    const width = PAD_X * 2 + Math.min(COLS, Math.max(1, orderedTopics.length)) * NODE_W + Math.max(0, Math.min(COLS, orderedTopics.length) - 1) * GAP_X;
    const height = PAD_Y * 2 + rows * NODE_H + (rows - 1) * GAP_Y;
    return { positions, width: Math.max(width, 640), height: Math.max(height, 220) };
  }, [orderedTopics]);

  const flash = (msg: string) => {
    setStatusMessage(msg);
    setErrorMsg(null);
    window.setTimeout(() => setStatusMessage((cur) => (cur === msg ? null : cur)), 3500);
  };

  const handleSaveLinks = async (nextLinks: PrerequisiteLink[], note: string) => {
    if (!activeMap) return;
    try {
      await api.updateSyllabusMapLinks(activeMap.id, nextLinks);
      await onDataChanged();
      flash(note);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update prerequisite links.');
    }
  };

  const handleAcceptLink = (linkId: string) => {
    if (!activeMap) return;
    const next = activeMap.prerequisiteLinks.map((l) =>
      l.id === linkId ? { ...l, status: 'confirmed' as const } : l,
    );
    void handleSaveLinks(next, 'Prerequisite confirmed.');
  };

  const handleRemoveLink = (linkId: string) => {
    if (!activeMap) return;
    const next = activeMap.prerequisiteLinks.filter((l) => l.id !== linkId);
    void handleSaveLinks(next, 'Prerequisite link removed.');
  };

  const handleSaveEditedLink = (linkId: string) => {
    if (!activeMap || !editingLinkLabel.trim()) return;
    const next = activeMap.prerequisiteLinks.map((l) =>
      l.id === linkId ? { ...l, fromLabel: editingLinkLabel.trim() } : l,
    );
    setEditingLinkId(null);
    void handleSaveLinks(next, 'Prerequisite label updated.');
  };

  const handleAddPrerequisite = () => {
    if (!activeMap || !selectedNode || !prereqFrom.trim()) return;
    let newLink: PrerequisiteLink;
    if (prereqExternal) {
      newLink = {
        id: makeLocalId('plink'),
        fromId: `ext:${prereqFrom.trim().toLowerCase().replace(/\W+/g, '-')}`,
        toId: selectedNode.id,
        fromLabel: prereqFrom.trim(),
        toLabel: selectedNode.topicTitle,
        isExternalSupporting: true,
        status: 'confirmed',
        reason: prereqReason.trim() || 'Added by student as an optional supporting topic outside the syllabus.',
      };
    } else {
      const fromNode = orderedTopics.find((n) => n.id === prereqFrom);
      if (!fromNode || fromNode.id === selectedNode.id) return;
      newLink = {
        id: makeLocalId('plink'),
        fromId: fromNode.id,
        toId: selectedNode.id,
        fromLabel: fromNode.topicTitle,
        toLabel: selectedNode.topicTitle,
        isExternalSupporting: false,
        status: 'confirmed',
        reason: prereqReason.trim() || 'Confirmed by student.',
      };
    }
    setPrereqFrom('');
    setPrereqReason('');
    setAddPrereqOpen(false);
    void handleSaveLinks([...activeMap.prerequisiteLinks, newLink], 'Prerequisite added.');
  };

  const beginEditChapters = () => {
    if (!activeMap) return;
    setDraftTopics(orderedTopics.map((n) => ({ ...n })));
    setEditingChapters(true);
  };

  const moveDraftTopic = (index: number, delta: -1 | 1) => {
    setDraftTopics((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy.map((tNode, idx) => ({ ...tNode, order: idx + 1 }));
    });
  };

  const saveDraftChapters = async () => {
    if (!activeMap) return;
    const cleaned = draftTopics
      .filter((tNode) => tNode.topicTitle.trim().length > 0)
      .map((tNode, idx) => ({
        ...tNode,
        topicTitle: tNode.topicTitle.trim(),
        chapterTitle: tNode.chapterTitle.trim() || tNode.topicTitle.trim(),
        unit: tNode.unit.trim() || 'Unit 1',
        order: idx + 1,
      }));
    if (cleaned.length === 0) {
      setErrorMsg('Keep at least one topic in your syllabus.');
      return;
    }
    setSavingTopics(true);
    try {
      await api.updateSyllabusMapTopics(activeMap.id, { topics: cleaned });
      await onDataChanged();
      setEditingChapters(false);
      flash('Syllabus chapters updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save chapter updates.');
    } finally {
      setSavingTopics(false);
    }
  };

  const handleDeleteMap = async (deleteOriginal: boolean) => {
    if (!activeMap) return;
    try {
      await api.deleteSyllabusMap(activeMap.id, deleteOriginal);
      setConfirmDeleteOpen(false);
      await onDataChanged();
      flash(deleteOriginal ? 'Deleted syllabus map and original upload.' : 'Deleted syllabus map (kept original upload).');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete syllabus map.');
    }
  };

  const handleDeleteUpload = async (uploadId: string) => {
    try {
      await api.deleteSyllabusUpload(uploadId);
      await onDataChanged();
      flash('Original upload removed.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove upload.');
    }
  };

  const openExplorerForNode = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    savedScrollTopRef.current = mapScrollRef.current?.scrollTop ?? window.scrollY;
    setExploringNodeId(nodeId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeExplorer = () => {
    setExploringNodeId(null);
    window.setTimeout(() => {
      if (mapScrollRef.current) {
        mapScrollRef.current.scrollTop = savedScrollTopRef.current;
      }
    }, 30);
  };

  const bookmarkedIds = useMemo(() => new Set(data.bookmarkedTopicNodeIds ?? []), [data.bookmarkedTopicNodeIds]);

  if (exploringNodeId && activeMap) {
    const targetNode = orderedTopics.find((n) => n.id === exploringNodeId) ?? null;
    if (targetNode) {
      return (
        <VisualTopicExplorerView
          data={data}
          map={activeMap}
          node={targetNode}
          topicState={topicStates[targetNode.id]}
          lang={lang}
          onBack={closeExplorer}
          onDataChanged={onDataChanged}
          onOpenLesson={onOpenLesson}
          onOpenLab={onOpenLab}
          onStartTopicTest={onStartTopicTest}
          onStartPractice={onStartPractice}
          onNavigate={onNavigate}
        />
      );
    }
  }

  if (showWizard) {
    return (
      <div className="space-y-6">
        <SyllabusUploadWizard
          student={data.student}
          lang={lang}
          bilingual={bilingual}
          initialInputTab={wizardInitialTab}
          onCancel={() => setShowWizard(false)}
          onConfirmed={async (newMapId) => {
            await onDataChanged();
            setActiveMapId(newMapId);
            setShowWizard(false);
            flash('Syllabus confirmed. All newly added topics start as Not assessed.');
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {t('map.title', lang, bilingual)}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {t('map.subtitle', lang, bilingual)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {uploads.length > 0 && (
            <button
              onClick={() => setShowUploadsPanel((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <FileArchive className="w-3.5 h-3.5" />
              Saved Uploads ({uploads.length})
            </button>
          )}
          <button
            onClick={() => setShowWizard(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            {t('map.uploadBtn', lang)}
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {statusMessage}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* Original Uploads Panel (separate from confirmed map) */}
      {showUploadsPanel && uploads.length > 0 && (
        <section className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Original Uploaded Files & Raw Text</h2>
              <p className="text-xs text-slate-500">Stored separately from your confirmed syllabus maps.</p>
            </div>
            <button onClick={() => setShowUploadsPanel(false)} className="p-1 text-slate-500 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-2">
            {uploads.map((u) => (
              <div
                key={u.id}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {u.title} · <span className="text-slate-500 font-normal">{u.sourceType.toUpperCase()}</span>
                    {u.originalFileName ? ` (${u.originalFileName})` : ''}
                  </p>
                  <p className="text-slate-500">
                    {u.subject} · {u.extractionStatus} · Saved {u.createdAt.slice(0, 10)}
                  </p>
                </div>
                <button
                  onClick={() => void handleDeleteUpload(u.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Delete original
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* EMPTY STATE */}
      {!activeMap ? (
        <div className="p-10 sm:p-14 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-4">
          <MapIcon className="w-10 h-10 text-blue-600 dark:text-cyan-400 mx-auto" />
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {t('map.emptyTitle', lang, bilingual)}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
            {t('map.emptyBody', lang)}
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => setShowWizard(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              {t('map.uploadBtn', lang)}
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Supports PDF (digital & scanned), JPG/PNG screenshots, DOCX, pasted text (EN / తెలుగు / हिन्दी), or manual chapter entry.
          </p>
        </div>
      ) : (
        <>
          {/* Confirmed Syllabus Selector + Controls */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              {confirmedMaps.length > 1 ? (
                <select
                  aria-label="Select confirmed syllabus"
                  value={activeMap.id}
                  onChange={(e) => {
                    setActiveMapId(e.target.value);
                    setEditingChapters(false);
                  }}
                  className="px-3 py-1.5 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {confirmedMaps.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title} ({m.subject})
                    </option>
                  ))}
                </select>
              ) : (
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">{activeMap.title}</h2>
                  <p className="text-xs text-slate-500">
                    {activeMap.subject} · {orderedTopics.length} topic(s)
                    {activeMap.examDate ? ` · Exam: ${activeMap.examDate}` : ''}
                    {' · '}Confirmed {activeMap.confirmedAt.slice(0, 10)}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 p-0.5">
                <button
                  onClick={() => setViewMode('map')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                    viewMode === 'map'
                      ? 'bg-slate-900 dark:bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  {t('map.viewMap', lang)}
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-slate-900 dark:bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <LayoutList className="w-3.5 h-3.5" />
                  {t('map.viewList', lang)}
                </button>
              </div>
              <button
                onClick={beginEditChapters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit chapters
              </button>
              <button
                onClick={() => setConfirmDeleteOpen(true)}
                aria-label="Delete confirmed syllabus"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          </div>

          {confirmDeleteOpen && (
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 space-y-3 text-xs">
              <p className="font-semibold text-rose-900 dark:text-rose-200">
                Delete “{activeMap.title}”? Choose whether to keep or delete the original uploaded copy:
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => void handleDeleteMap(false)}
                  className="px-3 py-1.5 font-semibold bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 rounded-lg cursor-pointer"
                >
                  Delete map only (keep original upload)
                </button>
                <button
                  onClick={() => void handleDeleteMap(true)}
                  className="px-3 py-1.5 font-semibold bg-rose-700 text-white rounded-lg cursor-pointer"
                >
                  Delete map & original upload
                </button>
                <button
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="px-3 py-1.5 font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Inline Chapter Editor */}
          {editingChapters && (
            <section className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Edit Confirmed Chapters & Order</h3>
                <button
                  onClick={() =>
                    setDraftTopics((prev) => [
                      ...prev,
                      {
                        id: makeLocalId('sn'),
                        unit: prev[prev.length - 1]?.unit ?? 'Unit 1',
                        chapterTitle: '',
                        topicTitle: '',
                        subtopics: [],
                        order: prev.length + 1,
                        examDate: activeMap.examDate,
                        flaggedForReview: false,
                        reviewReason: null,
                        mappedTopicId: null,
                        hasContent: false,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:text-cyan-300 border border-blue-300 dark:border-blue-700 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add topic
                </button>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {draftTopics.map((node, idx) => (
                  <div key={node.id} className="grid sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={node.unit}
                      onChange={(e) =>
                        setDraftTopics((prev) =>
                          prev.map((p) => (p.id === node.id ? { ...p, unit: e.target.value } : p)),
                        )
                      }
                      className="sm:col-span-2 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      type="text"
                      value={node.topicTitle}
                      onChange={(e) =>
                        setDraftTopics((prev) =>
                          prev.map((p) => (p.id === node.id ? { ...p, topicTitle: e.target.value } : p)),
                        )
                      }
                      placeholder="Topic title"
                      className="sm:col-span-5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      type="date"
                      value={node.examDate ?? ''}
                      onChange={(e) =>
                        setDraftTopics((prev) =>
                          prev.map((p) => (p.id === node.id ? { ...p, examDate: e.target.value || null } : p)),
                        )
                      }
                      className="sm:col-span-3 px-2 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <div className="sm:col-span-2 flex justify-end gap-1">
                      <button
                        disabled={idx === 0}
                        onClick={() => moveDraftTopic(idx, -1)}
                        className="p-1 text-slate-500 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        disabled={idx === draftTopics.length - 1}
                        onClick={() => moveDraftTopic(idx, 1)}
                        className="p-1 text-slate-500 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setDraftTopics((prev) => prev.filter((p) => p.id !== node.id))}
                        className="p-1 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  onClick={() => setEditingChapters(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  disabled={savingTopics}
                  onClick={() => void saveDraftChapters()}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  {savingTopics ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </section>
          )}

          {/* Legend (State Labels + Distinct Line Styles) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {(
                [
                  'not_yet_assessed',
                  'student_reported_difficulty',
                  'currently_learning',
                  'needs_practice',
                  'demonstrated_mastery',
                ] as ReadinessState[]
              ).map((sk) => (
                <span key={sk} className="inline-flex items-center gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${STATE_STYLE[sk].dot}`} />
                  {t(`map.state.${sk}`, lang)}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
              <span className="inline-flex items-center gap-1.5">
                <svg width="24" height="6" aria-hidden="true">
                  <line x1="0" y1="3" x2="24" y2="3" stroke="#94a3b8" strokeWidth="2" />
                </svg>
                {t('map.legendChapter', lang)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <svg width="24" height="6" aria-hidden="true">
                  <line x1="0" y1="3" x2="24" y2="3" stroke="#0284c7" strokeWidth="2" strokeDasharray="5 3" />
                </svg>
                {t('map.legendConfirmed', lang)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <svg width="24" height="6" aria-hidden="true">
                  <line x1="0" y1="3" x2="24" y2="3" stroke="#7c3aed" strokeWidth="2" strokeDasharray="2 3" />
                </svg>
                {t('map.legendSuggested', lang)}
              </span>
            </div>
          </div>

          {/* Main Grid: Map/List + Inspector */}
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8">
              {viewMode === 'map' ? (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
                  {/* Zoom Toolbar */}
                  <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/50">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      {t('map.notBlocked', lang)}
                    </span>
                    <div className="inline-flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                        aria-label="Zoom out"
                        className="p-1.5 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[11px] font-mono tabular-nums px-1.5 text-slate-600 dark:text-slate-300">
                        {Math.round(zoom * 100)}%
                      </span>
                      <button
                        onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
                        aria-label="Zoom in"
                        className="p-1.5 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setZoom(1)}
                        aria-label="Reset zoom"
                        className="p-1.5 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Scrollable Interactive Canvas */}
                  <div ref={mapScrollRef} className="overflow-auto p-2" style={{ maxHeight: '560px' }}>
                    <div
                      style={{
                        width: `${layout.width * zoom}px`,
                        height: `${layout.height * zoom}px`,
                        position: 'relative',
                      }}
                    >
                      <div
                        style={{
                          width: `${layout.width}px`,
                          height: `${layout.height}px`,
                          transform: `scale(${zoom})`,
                          transformOrigin: 'top left',
                          position: 'relative',
                        }}
                      >
                        {/* Connectors SVG */}
                        <svg
                          width={layout.width}
                          height={layout.height}
                          className="absolute inset-0 pointer-events-none"
                        >
                          <defs>
                            <marker
                              id="arrow-seq"
                              markerWidth="7"
                              markerHeight="7"
                              refX="6"
                              refY="3.5"
                              orient="auto"
                            >
                              <path d="M0,0 L7,3.5 L0,7 z" fill="#94a3b8" />
                            </marker>
                            <marker
                              id="arrow-confirmed"
                              markerWidth="8"
                              markerHeight="8"
                              refX="7"
                              refY="4"
                              orient="auto"
                            >
                              <path d="M0,0 L8,4 L0,8 z" fill="#0284c7" />
                            </marker>
                            <marker
                              id="arrow-suggested"
                              markerWidth="8"
                              markerHeight="8"
                              refX="7"
                              refY="4"
                              orient="auto"
                            >
                              <path d="M0,0 L8,4 L0,8 z" fill="#7c3aed" />
                            </marker>
                          </defs>

                          {/* 1. Chapter order lines (SOLID, subtle) */}
                          {orderedTopics.map((node, idx) => {
                            const next = orderedTopics[idx + 1];
                            if (!next) return null;
                            const p1 = layout.positions.get(node.id);
                            const p2 = layout.positions.get(next.id);
                            if (!p1 || !p2) return null;
                            if (p1.row === p2.row) {
                              return (
                                <line
                                  key={`seq-${node.id}-${next.id}`}
                                  x1={p1.x + NODE_W}
                                  y1={p1.y + NODE_H / 2}
                                  x2={p2.x - 4}
                                  y2={p2.y + NODE_H / 2}
                                  stroke="#94a3b8"
                                  strokeWidth="1.6"
                                  markerEnd="url(#arrow-seq)"
                                />
                              );
                            }
                            const midY = p1.y + NODE_H + GAP_Y / 2;
                            return (
                              <path
                                key={`seq-${node.id}-${next.id}`}
                                d={`M ${p1.x + NODE_W / 2} ${p1.y + NODE_H} L ${p1.x + NODE_W / 2} ${midY} L ${p2.x + NODE_W / 2} ${midY} L ${p2.x + NODE_W / 2} ${p2.y - 4}`}
                                fill="none"
                                stroke="#94a3b8"
                                strokeWidth="1.5"
                                markerEnd="url(#arrow-seq)"
                              />
                            );
                          })}

                          {/* 2. Prerequisite links (DASHED confirmed / DOTTED suggested) */}
                          {activeLinks
                            .filter((l) => !l.isExternalSupporting)
                            .map((link) => {
                              const p1 = layout.positions.get(link.fromId);
                              const p2 = layout.positions.get(link.toId);
                              if (!p1 || !p2) return null;
                              const isConfirmed = link.status === 'confirmed';
                              const sx = p1.x + NODE_W / 2;
                              const sy = p1.y;
                              const tx = p2.x + NODE_W / 2;
                              const ty = p2.y;
                              const curveY = Math.min(sy, ty) - 34;
                              return (
                                <path
                                  key={link.id}
                                  d={`M ${sx} ${sy} C ${sx} ${curveY}, ${tx} ${curveY}, ${tx} ${ty - 4}`}
                                  fill="none"
                                  stroke={isConfirmed ? '#0284c7' : '#7c3aed'}
                                  strokeWidth={isConfirmed ? '2.2' : '2'}
                                  strokeDasharray={isConfirmed ? '6 4' : '2 4'}
                                  markerEnd={isConfirmed ? 'url(#arrow-confirmed)' : 'url(#arrow-suggested)'}
                                />
                              );
                            })}
                        </svg>

                        {/* Topic Nodes */}
                        {orderedTopics.map((node) => {
                          const pos = layout.positions.get(node.id);
                          if (!pos) return null;
                          const st = topicStates[node.id];
                          const stateKey: ReadinessState = st?.state ?? 'not_yet_assessed';
                          const style = STATE_STYLE[stateKey];
                          const isSelected = selectedNode?.id === node.id;
                          const extLinks = activeLinks.filter((l) => l.toId === node.id && l.isExternalSupporting);

                          return (
                            <div
                              key={node.id}
                              style={{
                                position: 'absolute',
                                left: `${pos.x}px`,
                                top: `${pos.y}px`,
                                width: `${NODE_W}px`,
                                height: `${NODE_H}px`,
                              }}
                            >
                              {extLinks.length > 0 && (
                                <div className="absolute -top-5 left-0 right-0 flex gap-1 overflow-hidden">
                                  {extLinks.slice(0, 1).map((el) => (
                                    <span
                                      key={el.id}
                                      title={`Optional supporting topic outside syllabus: ${el.fromLabel}`}
                                      className={`truncate text-[10px] px-1.5 py-0.5 rounded border border-dashed ${
                                        el.status === 'confirmed'
                                          ? 'border-sky-500 text-sky-700 dark:text-sky-300 bg-sky-50/90 dark:bg-sky-950/70'
                                          : 'border-violet-400 text-violet-700 dark:text-violet-300 bg-violet-50/90 dark:bg-violet-950/70'
                                      }`}
                                    >
                                      +{el.fromLabel}
                                    </span>
                                  ))}
                                </div>
                              )}
                              <button
                                onClick={() => openExplorerForNode(node.id)}
                                title="Click to open interactive visual explanation"
                                className={`w-full h-full text-left p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${style.card} ${
                                  isSelected ? 'ring-2 ring-blue-600 shadow-sm' : 'hover:border-cyan-500 hover:shadow-md'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                  <span className="truncate">{node.unit}</span>
                                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                    {bookmarkedIds.has(node.id) && (
                                      <Bookmark className="w-3 h-3 text-amber-500 fill-amber-500" />
                                    )}
                                    #{node.order}
                                  </span>
                                </div>
                                <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
                                  {node.topicTitle}
                                </p>
                                <div className={`flex items-center justify-between gap-1 text-[10px] font-semibold ${style.text}`}>
                                  <span className="inline-flex items-center gap-1 truncate">
                                    <span className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`} />
                                    {t(`map.state.${stateKey}`, lang)}
                                  </span>
                                  <Compass className="w-3 h-3 text-cyan-600 dark:text-cyan-400 shrink-0" />
                                </div>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* Accessible List View */
                <div className="space-y-3">
                  {orderedTopics.map((node) => {
                    const st = topicStates[node.id];
                    const stateKey: ReadinessState = st?.state ?? 'not_yet_assessed';
                    const style = STATE_STYLE[stateKey];
                    const isSelected = selectedNode?.id === node.id;
                    const incoming = activeLinks.filter((l) => l.toId === node.id);

                    return (
                      <button
                        key={node.id}
                        onClick={() => openExplorerForNode(node.id)}
                        className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer ${style.card} ${
                          isSelected ? 'ring-2 ring-blue-600' : 'hover:border-cyan-500'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">
                              {node.unit} · Topic #{node.order}
                              {node.examDate ? ` · Exam ${node.examDate}` : ''}
                            </p>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                              {node.topicTitle}
                            </h3>
                            {node.subtopics.length > 0 && (
                              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                                Subtopics: {node.subtopics.join(', ')}
                              </p>
                            )}
                            {incoming.length > 0 && (
                              <p className="text-[11px] text-slate-500 mt-1">
                                Linked prerequisites: {incoming.map((i) => `${i.fromLabel} (${i.status})`).join(' · ')}
                              </p>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${style.text}`}>
                              <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                              {t(`map.state.${stateKey}`, lang)}
                            </span>
                            <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                              {st ? `${st.correct}/${st.attempts} graded` : '0/0 graded'}
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right-hand Student-Controlled Inspector */}
            <aside className="lg:col-span-4">
              {selectedNode && (
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5 sticky top-20">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-slate-500">
                      {activeMap.subject} · {selectedNode.unit} · #{selectedNode.order}
                      {selectedNode.examDate ? ` · Exam ${selectedNode.examDate}` : ''}
                    </p>
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white leading-snug">
                      {selectedNode.topicTitle}
                    </h2>
                    <p
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                        STATE_STYLE[selectedState?.state ?? 'not_yet_assessed'].text
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          STATE_STYLE[selectedState?.state ?? 'not_yet_assessed'].dot
                        }`}
                      />
                      {t(`map.state.${selectedState?.state ?? 'not_yet_assessed'}`, lang)}
                      {selectedState?.masteryPercent !== null && selectedState?.masteryPercent !== undefined
                        ? ` · ${selectedState.masteryPercent}%`
                        : ''}
                    </p>
                  </div>

                  {selectedNode.subtopics.length > 0 && (
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">Subtopics: </span>
                      {selectedNode.subtopics.join(', ')}
                    </div>
                  )}

                  {/* Evidence block */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
                    <p className="font-semibold text-slate-800 dark:text-slate-200">Readiness Evidence</p>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      {selectedState?.evidenceNote ?? 'No assessment responses recorded yet.'}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500">
                      Questions: {selectedState?.attempts ?? 0} · Correct: {selectedState?.correct ?? 0}
                      {selectedState?.lastAssessedAt ? ` · Last: ${selectedState.lastAssessedAt.slice(0, 10)}` : ''}
                    </p>
                  </div>

                  {/* Optional / Declinable Recommendation */}
                  {selectedState?.recommendation && !dismissedSuggestions[selectedNode.id] && (
                    <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-xs space-y-2">
                      <p className="text-blue-900 dark:text-blue-200 leading-relaxed">
                        {selectedState.recommendation}
                      </p>
                      <button
                        onClick={() =>
                          setDismissedSuggestions((prev) => ({ ...prev, [selectedNode.id]: true }))
                        }
                        className="text-[11px] font-semibold text-blue-700 dark:text-cyan-300 hover:underline cursor-pointer"
                      >
                        Dismiss suggestion (keep learning freely)
                      </button>
                    </div>
                  )}

                  {/* Prerequisites Management */}
                  <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 inline-flex items-center gap-1.5">
                        <Link2 className="w-3.5 h-3.5" />
                        Prerequisites
                      </h3>
                      <button
                        onClick={() => setAddPrereqOpen((prev) => !prev)}
                        className="text-[11px] font-semibold text-blue-700 dark:text-cyan-300 hover:underline cursor-pointer"
                      >
                        {addPrereqOpen ? 'Close' : '+ Add'}
                      </button>
                    </div>

                    {activeLinks.filter((l) => l.toId === selectedNode.id).length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No prerequisites linked for this topic.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {activeLinks
                          .filter((l) => l.toId === selectedNode.id)
                          .map((link) => (
                            <div
                              key={link.id}
                              className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs space-y-1.5"
                            >
                              {editingLinkId === link.id ? (
                                <div className="flex gap-1.5">
                                  <input
                                    type="text"
                                    value={editingLinkLabel}
                                    onChange={(e) => setEditingLinkLabel(e.target.value)}
                                    className="flex-1 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                                  />
                                  <button
                                    onClick={() => handleSaveEditedLink(link.id)}
                                    className="p-1 text-emerald-700 cursor-pointer"
                                    aria-label="Save link label"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => setEditingLinkId(null)}
                                    className="p-1 text-slate-500 cursor-pointer"
                                    aria-label="Cancel editing"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-start justify-between gap-2">
                                  <p className="font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                                    {link.fromLabel}
                                    {link.isExternalSupporting && (
                                      <span className="ml-1 font-normal text-[10px] text-violet-700 dark:text-violet-300">
                                        (outside syllabus)
                                      </span>
                                    )}
                                  </p>
                                  <span
                                    className={`text-[10px] font-semibold shrink-0 ${
                                      link.status === 'confirmed'
                                        ? 'text-sky-700 dark:text-sky-300'
                                        : 'text-violet-700 dark:text-violet-300'
                                    }`}
                                  >
                                    {link.status}
                                  </span>
                                </div>
                              )}
                              <p className="text-[11px] text-slate-500 leading-snug">{link.reason}</p>
                              <div className="flex flex-wrap gap-2 pt-0.5 text-[11px] font-semibold">
                                {link.status === 'suggested' && (
                                  <button
                                    onClick={() => handleAcceptLink(link.id)}
                                    className="text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                                  >
                                    Accept
                                  </button>
                                )}
                                <button
                                  onClick={() => {
                                    setEditingLinkId(link.id);
                                    setEditingLinkLabel(link.fromLabel);
                                  }}
                                  className="text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  onClick={() => handleRemoveLink(link.id)}
                                  className="text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          ))}
                      </div>
                    )}

                    {addPrereqOpen && (
                      <div className="p-2.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20 space-y-2 text-xs">
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-violet-700 dark:text-violet-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={prereqExternal}
                            onChange={(e) => {
                              setPrereqExternal(e.target.checked);
                              setPrereqFrom('');
                            }}
                          />
                          Optional supporting topic outside syllabus
                        </label>
                        {prereqExternal ? (
                          <input
                            type="text"
                            value={prereqFrom}
                            onChange={(e) => setPrereqFrom(e.target.value)}
                            placeholder="Topic name"
                            className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                        ) : (
                          <select
                            value={prereqFrom}
                            onChange={(e) => setPrereqFrom(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                          >
                            <option value="">Choose syllabus topic…</option>
                            {orderedTopics
                              .filter((n) => n.id !== selectedNode.id)
                              .map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.topicTitle}
                                </option>
                              ))}
                          </select>
                        )}
                        <input
                          type="text"
                          value={prereqReason}
                          onChange={(e) => setPrereqReason(e.target.value)}
                          placeholder="Short reason (optional)"
                          className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <button
                          onClick={handleAddPrerequisite}
                          className="w-full py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded cursor-pointer"
                        >
                          Save Prerequisite Link
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Student-initiated actions (never auto-started) */}
                  <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <button
                      onClick={() => openExplorerForNode(selectedNode.id)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-cyan-600 to-blue-700 hover:from-cyan-700 hover:to-blue-800 rounded-lg cursor-pointer"
                    >
                      <Compass className="w-4 h-4" />
                      {t('explorer.openVisual', lang)}
                    </button>
                    {selectedNode.mappedTopicId ? (
                      <>
                        <button
                          onClick={() => onOpenLesson(selectedNode.mappedTopicId!)}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          {t('map.action.learn', lang)}
                        </button>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={() => onStartPractice(activeMap.subject, selectedNode.mappedTopicId!)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:border-blue-500 rounded-lg cursor-pointer"
                          >
                            {t('map.action.practise', lang)}
                          </button>
                          <button
                            onClick={() => onStartTopicTest(activeMap.subject, selectedNode.mappedTopicId!)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:border-cyan-500 rounded-lg cursor-pointer"
                          >
                            <Target className="w-3.5 h-3.5" />
                            {t('map.action.readinessTest', lang)}
                          </button>
                        </div>
                        {selectedState?.recommendedLabId && (
                          <button
                            onClick={() => onOpenLab(selectedState.recommendedLabId!)}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-violet-800 dark:text-violet-200 bg-violet-50 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 rounded-lg cursor-pointer"
                          >
                            <Beaker className="w-3.5 h-3.5" />
                            {t('map.action.lab', lang)}
                          </button>
                        )}
                      </>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          This is a custom topic from your syllabus without built-in graded items yet. You can study it with the AI Mentor or track progress in your planner.
                        </p>
                        {onNavigate && (
                          <button
                            onClick={() => onNavigate('mentor')}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            Ask AI Mentor about this topic
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
