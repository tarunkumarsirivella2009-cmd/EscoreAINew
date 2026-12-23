# ESCORE — Understand Your Weakness. Master Your Future.

*Your Personal Academic Intelligence Platform.*

**ESCORE** is an intelligent academic assessment and personalized learning platform for students from **Preschool through B.Tech**. It combines diagnostic response prediction, distractor-mapped misconception detection, an Academic DNA learner model, OCR-powered syllabus planning, a private Documents Vault, printable Progress Reports, real-activity Achievements, and a 3-mode AI Academic Mentor (with an explicit offline curated guide mode when no API key is configured).

## Architecture Overview

- **Frontend**: React 19, Vite, Tailwind CSS v4, Recharts, Lucide React, and client-side Tesseract.js OCR.
- **Backend**: Express (`server.ts`) serving both `/api/*` endpoints and Vite dev middleware (port `3000`).
- **Persistence**: Atomic JSON-backed relational store (`server/db.ts` -> `data/escore-db.json`) with per-student scoping for academics, assessments, syllabus items, documents, mentor conversations, study plans, revisions, and mistake notebook entries.
- **Diagnostic Engine (`server/engine.ts`)**:
  - 2PL IRT response probability: `P(correct) = σ(a · (θ − b))` inspired by the *Diagnostic Questions (NeurIPS 2020)* educational challenge.
  - Shannon entropy reduction (bits) & Fisher information question selection.
  - Recency-weighted mastery scoring with a 2-question minimum evidence rule before labeling a topic weak.
  - Server-computed gamification (XP, Levels, streaks, weekly goal progress, badges) tied strictly to completed assessments, revisions, chapters, and document uploads.
- **AI Academic Mentor (`server/mentor.ts`)**:
  - Server-side `@google/genai` Interactions API (`ai.interactions.create`, model `gemini-helium`, `store: false`) using `GEMINI_API_KEY` from the environment — never exposed to the browser.
  - Three modes: **Teacher**, **Parent**, and **Friend**, with 7 contextual quick actions and flag-inaccurate reporting.
  - When `GEMINI_API_KEY` is not set, explicitly operates in **Offline Curated Guide Mode** and labels replies clearly as curated offline guides.

## Navigation Sections

1. **Dashboard** — Today's Mission, improvement trend, weak-topic heatmap, misconceptions, Level/XP summary, and quick mentor access.
2. **Academic DNA** — Measured accuracy vs. recency-weighted estimated mastery, prediction calibration, Weakness Detection Engine, and repeated mistakes.
3. **Assessments** — Adaptive diagnostic quizzes with live Predicted Correct % and Info Gain (bits), plus instant misconception diagnosis.
4. **Learn Ahead** — Upload syllabus images with Tesseract.js OCR, review/edit extracted text, and organize chapters.
5. **Syllabus Explorer** — Subject → Unit → Chapter hierarchy with `upcoming` / `in_progress` / `completed` status, `needsRevision` flags, and inline chapter creation.
6. **AI Mentor** — Persistent chat across Teacher, Parent, and Friend modes with anonymized learner context and offline fallback clarity.
7. **Study Planner** — Prerequisite-aware daily study schedule and spaced-repetition revision tracking.
8. **Documents** — Drag-and-drop academic vault (`report_card`, `question_paper`, `syllabus`, `answer_sheet`, `notes`) with OCR extraction, manual editing, and privacy delete.
9. **Progress Reports** — Printable/PDF-ready `Full Academic` and `Parent Summary` reports via browser print.
10. **Achievements** — Earned XP, Level, streak, weekly study goals, and unlockable badges.
11. **Settings** — Profile management, demo switching, light/dark appearance, and demo data reset.

Additional linked views (`academics`, `mistakes`, `progress`) remain accessible directly from dashboard and workflow links.

## Environment Variables

See `.env.example`:

- `GEMINI_API_KEY` *(optional)* — Enables live AI Academic Mentor responses via server-side Gemini Interactions API. Core platform features and the clearly labeled offline mentor guide work without it.
- `APP_URL` *(auto-injected in hosted environments)* — Base application URL.

## API Summary

- `GET /api/students` · `POST /api/students` — List and onboard student profiles.
- `GET /api/dashboard/:studentId` — Full student workspace payload (including `gamification`, `documents`, `mentorMessages`, `aiConfigured`).
- `POST /api/academics` — Record historical exam marks.
- `POST /api/assessments/start` · `POST /api/assessments/:sessionId/answer` — Start adaptive diagnostic sessions and submit answers.
- `POST /api/learn-ahead` · `POST /api/learn-ahead/:syllabusId/chapter` · `PATCH /api/learn-ahead/:syllabusId/chapter/:chapterId` — Manage syllabuses and chapter status/revision flags.
- `POST /api/documents` · `DELETE /api/documents/:docId` — Save and delete categorized academic documents.
- `POST /api/mentor/chat` · `PATCH /api/mentor/:messageId/flag` · `DELETE /api/mentor/:studentId` — Mentor chat, flag-inaccurate feedback, and conversation reset.
- `POST /api/study-plan/toggle` · `PATCH /api/revisions/:id` · `PATCH /api/mistakes/:id` — Update daily tasks, spaced revisions, and mistake notebook items.
- `POST /api/reset-demo` — Restore clean seeded demo accounts (`Aarav Rao` Class 10, `Meera Nair` B.Tech).

## Commands & Testing

```bash
npm install
npm run dev                        # Starts Express + Vite middleware on http://localhost:3000
npm run build                      # Builds the production frontend bundle
npm start                          # Runs server.ts directly (Node 22+)
npm run lint                       # Runs TypeScript type-checking
node --test server/engine.test.ts  # Runs diagnostic engine unit tests
```

## Three-Minute Hackathon Demo Script

1. On the welcome screen, click **Explore Class 10 Demo** (**Aarav Rao** — CBSE Class 10 Mathematics).
2. Inspect the **Dashboard** (**Today's Mission**, Level/XP summary, weak-topic heatmap, and misconception alerts).
3. Open **Academic DNA** to show measured accuracy vs. estimated mastery, calibration, and the 2-question minimum evidence weakness engine.
4. Launch **Assessments**, point out live **Predicted Correct %** and **Info Gain (bits)**, then pick a distractor to trigger real-time misconception detection.
5. Open **Learn Ahead** and **Syllabus Explorer** — extract a sample syllabus via Tesseract.js OCR, update chapter statuses, and flag a chapter for revision.
6. Upload or load a sample record inside **Documents**, then visit **AI Mentor** to test Teacher/Parent/Friend modes and quick actions.
7. Open **Progress Reports** (switch between Full Academic and Parent Summary) and **Achievements** to show print-ready reports and real-activity XP.
8. Switch the bottom-left profile dropdown to **Meera Nair (B.Tech 2nd Year)** to demonstrate Preschool-to-B.Tech adaptability.

## Known Limitations & Future Work

- **Curated question bank**: Ships with representative diagnostic questions spanning Preschool through B.Tech rather than complete multi-board textbook repositories.
- **Client-side OCR**: Tesseract.js extracts text from uploaded images cleanly; multi-page scanned PDFs and complex handwriting may require manual edits before saving.
- **Single-node JSON store**: `data/escore-db.json` is ideal for zero-setup hackathon demos; migrating to PostgreSQL/SQLite with multi-role Parent/Teacher authentication is the natural production next step.
