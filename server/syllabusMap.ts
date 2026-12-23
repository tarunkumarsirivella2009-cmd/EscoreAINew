import type {
  ConfirmedSyllabusMap,
  DatabaseSchema,
  PrerequisiteLink,
  ReadinessState,
  Student,
  StudentReadinessMapPayload,
  StudentReadinessTopicState,
  SyllabusTopicNode,
  Topic,
} from '../src/types/escore.ts';
import { getRecommendedLabForTopic } from './intelligence.ts';
import { mapChapterTitleToTopic, computeStudentTopicMasteries } from './engine.ts';

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Flags suspicious OCR lines (garbled glyphs, very short fragments, excessive symbols)
 * so the student always reviews them before confirming.
 */
function checkLineNeedsReview(line: string): { flagged: boolean; reason: string | null } {
  const trimmed = line.trim();
  if (trimmed.length < 4) {
    return { flagged: true, reason: 'Very short text fragment — verify or merge with a chapter title.' };
  }
  const weirdSymbols = (trimmed.match(/[~`^|\\{}<>@#]/g) ?? []).length;
  if (weirdSymbols >= 2) {
    return { flagged: true, reason: 'Possible OCR symbol noise — please check spelling.' };
  }
  const digitsRatio = (trimmed.match(/\d/g) ?? []).length / Math.max(1, trimmed.length);
  if (digitsRatio > 0.55) {
    return { flagged: true, reason: 'Mostly numbers — confirm this is an actual topic name.' };
  }
  return { flagged: false, reason: null };
}

function sanitizePdfLine(raw: string): string {
  return raw
    .replace(/\uFFFD+/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\ufb01/g, 'fi')
    .replace(/\ufb02/g, 'fl')
    .replace(/\ufb00/g, 'ff')
    .replace(/\ufb03/g, 'ffi')
    .replace(/\ufb04/g, 'ffl')
    .replace(/\s+/g, ' ')
    .trim();
}

function isIrrelevantSyllabusNoise(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;
  // Page numbers like "Page 1", "Page 2 of 10", "1 / 12", "- 4 -"
  if (/^(?:page\s*\d+(?:\s*(?:of|\/)\s*\d+)?|-\s*\d+\s*-|\d+\s*\/\s*\d+)$/i.test(trimmed)) {
    return true;
  }
  // College / University / Accreditation / Department administrative headers
  if (
    /\b(?:institute of technology|college of engineering|engineering college|university of|technological university|autonomous institution|approved by aicte|affiliated to|naac\s+accredited|nba\s+accredited|department of\s+(?:computer|electrical|electronics|mechanical|civil|physics|chemistry|mathematics|science|basic|humanities|ai|it))\b/i.test(
      trimmed,
    )
  ) {
    return true;
  }
  // Course outcome boilerplate intro
  if (/^at\s+the\s+end\s+of\s+(?:the\s+)?(?:unit|course|module|semester),?\s+the\s+student(?:s)?\s+will\s+be\s+able\s+to/i.test(trimmed)) {
    return true;
  }
  if (/^(?:course\s+outcomes?|learning\s+outcomes?|program\s+outcomes?)\s*[:–—-]?$/i.test(trimmed)) {
    return true;
  }
  // Administrative headers & credit lines
  if (
    /^(?:course\s*(?:code|title|objectives?|outcomes?|credits?)|prerequisites?|co-?requisites?|total\s*(?:hours|periods|marks)|teaching\s*hours|internal\s*marks|external\s*marks|regulation|academic\s*year|semester\s*[-–—:]?\s*[ivx\d]*|w\.?e\.?f\.?|lecture\s*hours|tutorial\s*hours|practical\s*hours)\b/i.test(
      trimmed,
    ) ||
    /\bL\s*[-–—/\s]*T\s*[-–—/\s]*P\s*[-–—/\s]*C\b/i.test(trimmed) ||
    (/^(?:b\.?\s*tech|m\.?\s*tech|b\.?\s*e|m\.?\s*e|b\.?\s*sc)\b/i.test(trimmed) &&
      /\b(?:sem(?:ester)?|year|r\d{2}|credits?|regulation)\b/i.test(trimmed))
  ) {
    return true;
  }
  // Branch abbreviations alone (e.g., "CSE", "ECE", "B.TECH CSE", "R22")
  if (/^(?:b\.?\s*tech|m\.?\s*tech|jntu[hk]?|r\d{2}|cse|ece|eee|mech|civil|it|ai&ml|aids|ds)(?:\s*[-–—/,]\s*(?:cse|ece|eee|mech|civil|it|sem\s*[ivx\d]+|year\s*[ivx\d]+))*$/i.test(trimmed)) {
    return true;
  }
  // Textbook / Reference book headers & citations
  if (
    /^(?:text\s*books?|reference\s*books?|suggested\s*readings?|e-?resources?|web\s*references?|bibliography|recommended\s*books?)\s*[:–—-]?$/i.test(
      trimmed,
    )
  ) {
    return true;
  }
  if (
    /(?:\bISBN\b|\bMcGraw[-\s]?Hill\b|\bPearson\b|\bWiley\b|\bSpringer\b|\bOxford University Press\b|\bPrentice Hall\b|\bPHI Learning\b|\bS\.?\s*Chand\b|\bKhanna Publishers\b|\b\d+(?:st|nd|rd|th)\s+Ed(?:ition)?\b|\bPublications?\b)/i.test(
      trimmed,
    )
  ) {
    return true;
  }
  // Incomplete fragments ending with trailing prepositions/colons like "to:" or "be able to" or "such as"
  if (/(?:will be able to|in order to|such as|including|consisting of|following)\s*[:.,-]?$/i.test(trimmed)) {
    return true;
  }
  return false;
}

function toTitleCaseAcademic(phrase: string): string {
  const minor = new Set(['and', 'or', 'of', 'in', 'to', 'for', 'with', 'on', 'by', 'the', 'a', 'an', 'at']);
  return phrase
    .split(/\s+/)
    .map((w, idx) => {
      const lower = w.toLowerCase();
      if (idx > 0 && minor.has(lower)) return lower;
      // Preserve existing acronyms/formulas (e.g., LED, MOSFET, 2NF, p-n)
      if (/^[A-Z0-9]{2,}$/.test(w) || /[=^_()]/.test(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ');
}

function cleanOutcomeToTopicTitle(rawLine: string): { topicTitle: string; originalStatement: string | null } {
  const original = rawLine.trim();
  // Strip CO1: / LO2: / PO1: prefix
  let cleaned = original.replace(/^(?:CO|LO|PO|PSO)\s*\d+\s*[:.)–—-]?\s*/i, '').trim();
  // Strip trailing Bloom's taxonomy tags like (L3), [L2], (K4), [BL3]
  const hadBloomTag = /\s*[\[(]\s*(?:L|K|BL)\s*\d+(?:\s*[-,]\s*(?:L|K|BL)?\s*\d+)*\s*[\])]\s*\.?$/i.test(cleaned);
  cleaned = cleaned.replace(/\s*[\[(]\s*(?:L|K|BL)\s*\d+(?:\s*[-,]\s*(?:L|K|BL)?\s*\d+)*\s*[\])]\s*\.?$/i, '').trim();

  // Specific clean academic mappings for classic outcome phrasing
  const partialDiffMatch = cleaned.match(/^(?:calculate|compute|find|determine|apply|use)\s+(?:the\s+)?partial\s+derivatives?\b.*$/i);
  if (partialDiffMatch) {
    return {
      topicTitle: 'Partial Differentiation',
      originalStatement: original,
    };
  }

  const verbMatch = cleaned.match(
    /^(?:determine|understand|explain|analyze|analyse|apply|evaluate|derive|solve|compute|calculate|describe|illustrate|compare|demonstrate|study|learn|identify|examine|verify|prove|state|classify|formulate|interpret|construct)\s+(?:the\s+)?(.+)$/i,
  );
  const looksLikeFullOutcome =
    hadBloomTag ||
    /^(?:CO|LO|PO)\s*\d+/i.test(original) ||
    (verbMatch && /\b(?:of a|for a|and use them|to analyze|to analyse|to solve|in order to|given)\b/i.test(cleaned));

  if (verbMatch && looksLikeFullOutcome) {
    let core = verbMatch[1].trim().replace(/[.]+$/, '');
    // Trim trailing purpose clause like "and use them to analyze a function"
    core = core.replace(/\s+and\s+use\s+(?:them|it)\s+to\s+.+$/i, '').trim();
    // Trim trailing generic "of a matrix" / "of a system" / "of a square matrix"
    core = core.replace(/\s+of\s+(?:a|an|the)\s+(?:given\s+|square\s+)?(?:matrix|matrices|system|function|equation|circuit|material)$/i, '').trim();
    if (core.length >= 4) {
      return {
        topicTitle: toTitleCaseAcademic(core),
        originalStatement: original,
      };
    }
  }

  // Remove trailing period only on clean single-sentence statements
  const stripped = cleaned.replace(/\.$/, '').trim();
  return { topicTitle: stripped, originalStatement: stripped !== original ? original : null };
}

/**
 * Parses flexible syllabus text (English, Telugu, Hindi, or mixed) into structured
 * Subject -> Unit/Chapter -> Topic -> Subtopics without inventing curriculum order or links.
 */
export function parseFlexibleSyllabus(
  rawText: string,
  subject: string,
  existingTopics: Topic[],
  examDate: string | null = null,
): { topics: SyllabusTopicNode[]; suggestedLinks: PrerequisiteLink[]; duplicateCount: number } {
  const rawLines = rawText
    .split(/\r?\n/)
    .map((l) => sanitizePdfLine(l.replace(/^[-*•·\s]+/, '')))
    .filter((l) => l.length > 0);

  const nodes: SyllabusTopicNode[] = [];
  const seenKeys = new Set<string>();
  let duplicateCount = 0;
  let currentUnit = 'Unit 1';
  let currentChapter = '';
  let currentPage: number | null = null;
  let order = 1;
  let inTextbookSection = false;

  for (const line of rawLines) {
    // Capture page marker emitted by PDF extractor
    const pageMarker = line.match(/^\[\[PAGE\s+(\d+)\]\]$/i);
    if (pageMarker) {
      currentPage = Number(pageMarker[1]);
      continue;
    }

    // Detect start of textbooks/references section at end of syllabus
    if (/^(?:text\s*books?|reference\s*books?|suggested\s*readings?|recommended\s*books?|bibliography)\s*[:–—-]?$/i.test(line)) {
      inTextbookSection = true;
      continue;
    }

    // Match Unit / Chapter / Module headings (English, Telugu, Hindi)
    const unitMatch = line.match(
      /^((?:unit|chapter|module|section|యూనిట్|అధ్యాయం|इकाई|अध्याय)\s*[\dIVXivx]+)[:\s.–—-]*(.*)$/i,
    );
    if (unitMatch) {
      inTextbookSection = false;
      currentUnit = unitMatch[1].replace(/\s+/g, ' ').trim();
      const rest = unitMatch[2].trim();
      if (rest.length === 0) continue;
      currentChapter = rest;
    }

    if (inTextbookSection) {
      continue;
    }

    // Skip obvious pure header lines ending with "syllabus"
    if (/^\s*[\w\s\-&()]+syllabus\s*$/i.test(line) && !unitMatch) {
      continue;
    }

    if (!unitMatch && isIrrelevantSyllabusNoise(line)) {
      continue;
    }

    const contentPart = unitMatch ? unitMatch[2].trim() : line;
    const { topicTitle: cleanedContent, originalStatement } = cleanOutcomeToTopicTitle(contentPart);

    // Detect inline subtopics separated by ":" or spaced " – " / " — " (do not split Cayley–Hamilton)
    let topicTitle = cleanedContent;
    let subtopics: string[] = [];

    const colonSplit = cleanedContent.split(/(?::|\s+[–—]\s+)/);
    if (colonSplit.length >= 2 && colonSplit[0].trim().length >= 3) {
      const candidateTitle = colonSplit[0].trim();
      const tail = colonSplit.slice(1).join(':').trim();
      const subs = tail
        .split(/[,;|]/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2);
      if (subs.length >= 1) {
        topicTitle = candidateTitle;
        subtopics = subs;
      }
    }

    // Deduplicate across exact unit+topic or repeated pure unit headings
    const dedupeKey = topicTitle.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!dedupeKey) continue;
    if (seenKeys.has(dedupeKey)) {
      duplicateCount += 1;
      continue;
    }
    seenKeys.add(dedupeKey);

    const mapped = mapChapterTitleToTopic(topicTitle, subject, existingTopics);
    const review = checkLineNeedsReview(topicTitle);

    nodes.push({
      id: makeLocalId('sn'),
      unit: currentUnit,
      chapterTitle: originalStatement || currentChapter || topicTitle,
      topicTitle,
      subtopics,
      order: order++,
      examDate: examDate || null,
      flaggedForReview: review.flagged,
      reviewReason: review.reason,
      mappedTopicId: mapped ? mapped.id : null,
      hasContent: Boolean(mapped?.hasLessonContent),
      completed: false,
      pageRef: currentPage,
    });
  }

  const suggestedLinks = suggestRelevantPrerequisites(nodes, existingTopics);
  return { topics: nodes, suggestedLinks, duplicateCount };
}

/**
 * Conservative prerequisite suggestion engine:
 * - Never assumes an earlier chapter is automatically a prerequisite for a later chapter.
 * - Marks every link as 'suggested' (unconfirmed) so the student decides to accept, edit, or remove.
 * - Allows prerequisites outside the syllabus to appear as optional supporting topics.
 */
export function suggestRelevantPrerequisites(
  nodes: SyllabusTopicNode[],
  existingTopics: Topic[],
): PrerequisiteLink[] {
  const links: PrerequisiteLink[] = [];
  const seenPairs = new Set<string>();
  const nodeByMappedId = new Map<string, SyllabusTopicNode>();
  for (const n of nodes) {
    if (n.mappedTopicId) nodeByMappedId.set(n.mappedTopicId, n);
  }

  const topicMap = new Map(existingTopics.map((t) => [t.id, t]));

  // 1. Mapped internal ESCORE topic prerequisite knowledge
  for (const node of nodes) {
    if (!node.mappedTopicId) continue;
    const topic = topicMap.get(node.mappedTopicId);
    if (!topic || topic.prerequisites.length === 0) continue;
    for (const pId of topic.prerequisites) {
      const pTopic = topicMap.get(pId);
      if (!pTopic) continue;
      const internalTarget = nodeByMappedId.get(pId);
      const fromId = internalTarget ? internalTarget.id : `ext:${pId}`;
      const key = `${fromId}->${node.id}`;
      if (seenPairs.has(key) || fromId === node.id) continue;
      seenPairs.add(key);

      links.push({
        id: makeLocalId('plink'),
        fromId,
        toId: node.id,
        fromLabel: internalTarget ? internalTarget.topicTitle : pTopic.name,
        toLabel: node.topicTitle,
        isExternalSupporting: !internalTarget,
        status: 'suggested',
        reason: internalTarget
          ? `Suggested because ${pTopic.name} is typically helpful before ${node.topicTitle}.`
          : `Optional supporting topic outside your uploaded syllabus that helps with ${node.topicTitle}.`,
      });
    }
  }

  // 2. Conservative keyword rules across custom non-mapped topics (only well-established concept dependencies)
  const rules: Array<{ targetMatch: RegExp; prereqMatch: RegExp; label: string; reason: string }> = [
    {
      targetMatch: /integrat|antiderivative|समाकलन|సమాకలన/i,
      prereqMatch: /differentiat|derivative|chain rule|అవకలన|अवकलन/i,
      label: 'Differentiation & Derivatives',
      reason: 'Integration reverses differentiation; verifying derivative rules helps prevent sign/power mistakes.',
    },
    {
      targetMatch: /backpropagation|gradient descent|neural network/i,
      prereqMatch: /partial deriv|differentiat|calculus|chain rule|linear algebra/i,
      label: 'Chain Rule & Derivatives',
      reason: 'Backpropagation relies on applying the chain rule to compute gradients.',
    },
    {
      targetMatch: /series and parallel|circuit analysis|kirchhoff/i,
      prereqMatch: /ohm|voltage|current|resistance/i,
      label: "Ohm's Law (V = I × R)",
      reason: 'Network resistance and branch current calculations build on Ohm’s Law.',
    },
    {
      targetMatch: /normaliz|2nf|3nf|bcnf/i,
      prereqMatch: /functional depend|primary key|relational/i,
      label: 'Keys & Functional Dependencies',
      reason: 'Database normalization rules test whether attributes depend on the full key.',
    },
  ];

  for (const node of nodes) {
    const textToTest = `${node.topicTitle} ${node.subtopics.join(' ')}`;
    for (const r of rules) {
      if (!r.targetMatch.test(textToTest)) continue;
      const matchedInSyllabus = nodes.find(
        (other) => other.id !== node.id && r.prereqMatch.test(`${other.topicTitle} ${other.subtopics.join(' ')}`),
      );
      const fromId = matchedInSyllabus ? matchedInSyllabus.id : `ext:${r.label.toLowerCase().replace(/\W+/g, '-')}`;
      const key = `${fromId}->${node.id}`;
      if (seenPairs.has(key)) continue;
      // Avoid duplicating if same target already has a mapped link matching label
      if (links.some((l) => l.toId === node.id && l.fromLabel.toLowerCase().includes(r.label.split(' ')[0].toLowerCase()))) {
        continue;
      }
      seenPairs.add(key);
      links.push({
        id: makeLocalId('plink'),
        fromId,
        toId: node.id,
        fromLabel: matchedInSyllabus ? matchedInSyllabus.topicTitle : r.label,
        toLabel: node.topicTitle,
        isExternalSupporting: !matchedInSyllabus,
        status: 'suggested',
        reason: matchedInSyllabus
          ? r.reason
          : `Optional supporting topic outside your uploaded syllabus: ${r.reason}`,
      });
    }
  }

  return links;
}

/**
 * Computes readiness states strictly from actual assessment evidence and completed lessons.
 * Newly uploaded topics ALWAYS start as 'not_yet_assessed'.
 * Never marks a topic weak from a single incorrect answer ('insufficient_evidence').
 */
export function computeStudentSyllabusReadiness(
  db: DatabaseSchema,
  student: Student,
  maps: ConfirmedSyllabusMap[],
): StudentReadinessMapPayload[] {
  const masteries = computeStudentTopicMasteries(db, student);
  const masteryByTopicId = new Map(masteries.map((m) => [m.topicId, m]));
  const completedLessons = new Set(db.completedLessons[student.id] ?? []);
  const openProblems = (db.reportedProblems ?? []).filter(
    (p) => p.studentId === student.id && p.status === 'open' && p.requestType === 'difficulty',
  );
  const activeDiffGoals = (db.studentGoals ?? []).filter(
    (g) => g.studentId === student.id && g.status === 'active' && g.mode === 'fix_difficulty',
  );

  return maps.map((map) => {
    const topicStates: Record<string, StudentReadinessTopicState> = {};

    for (const node of map.topics) {
      const mappedId = node.mappedTopicId;
      const m = mappedId ? masteryByTopicId.get(mappedId) : null;
      const attempts = m?.attempts ?? 0;
      const correct = m?.correct ?? 0;
      const score = m?.weightedMastery ?? null;
      const lastAssessedAt = m?.lastAssessedAt ?? null;
      const lessonDone = Boolean(mappedId && completedLessons.has(mappedId)) || Boolean(node.completed);

      const hasReportedDifficulty =
        openProblems.some(
          (p) =>
            p.nodeId === node.id ||
            (mappedId && p.mappedTopicId === mappedId) ||
            p.topicTitle.trim().toLowerCase() === node.topicTitle.trim().toLowerCase(),
        ) ||
        activeDiffGoals.some(
          (g) =>
            g.nodeId === node.id ||
            (mappedId && g.mappedTopicId === mappedId) ||
            g.topicTitle.trim().toLowerCase() === node.topicTitle.trim().toLowerCase(),
        );

      let state: ReadinessState = 'not_yet_assessed';
      let evidenceNote = 'No assessment responses recorded yet. A syllabus lists what to learn, not what you already know.';
      let recommendation: string | null = 'Optional next step: start with a short diagnostic check or jump straight into learning.';

      if (attempts === 0 && hasReportedDifficulty) {
        state = 'student_reported_difficulty';
        evidenceNote = 'You reported this topic as difficult. No graded answers recorded yet — take a short diagnostic to confirm exact gaps.';
        recommendation = 'Optional next step: take a short diagnostic check or study the concept explanation first.';
      } else if (attempts === 0 && lessonDone) {
        state = 'currently_learning';
        evidenceNote = 'You started/completed study work on this topic, with 0 graded questions recorded yet.';
        recommendation = 'Optional next step: try a short check whenever you feel ready.';
      } else if (attempts === 1) {
        state = 'insufficient_evidence';
        evidenceNote = `Only 1 graded response recorded (${correct}/1 correct). ESCORE never infers weakness or mastery from a single answer.`;
        recommendation = 'Optional next step: answer 1–2 more questions to gather enough evidence.';
      } else if (attempts >= 2 && score !== null && score >= 75) {
        state = 'demonstrated_mastery';
        evidenceNote = `${correct}/${attempts} correct (${score}% recency-weighted mastery).`;
        recommendation = null;
      } else if (attempts >= 2 && score !== null && score < 75) {
        state = 'needs_practice';
        evidenceNote = `${correct}/${attempts} correct (${score}% recency-weighted mastery).${
          m?.topMisconception ? ` Recurring pattern: ${m.topMisconception}.` : ''
        }`;
        recommendation = 'Suggested (optional): review the worked example before retesting.';
      }

      const lab = mappedId ? getRecommendedLabForTopic(mappedId) : null;
      topicStates[node.id] = {
        nodeId: node.id,
        state,
        masteryPercent: score,
        attempts,
        correct,
        lastAssessedAt,
        evidenceNote,
        recommendation,
        recommendedLabId: lab?.labId ?? null,
        hasLesson: Boolean(node.hasContent || mappedId),
      };
    }

    return {
      mapId: map.id,
      subject: map.subject,
      title: map.title,
      examDate: map.examDate,
      topicStates,
    };
  });
}
