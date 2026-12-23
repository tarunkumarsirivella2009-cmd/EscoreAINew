import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateAreaCurve,
  evaluateCircuits,
  evaluateLoopArray,
  evaluateOhmsLaw,
  evaluateProjectile,
  evaluateSlopeDiff,
} from './labs.ts';
import { computeConsecutiveStreak, computeLearningGaps, recordStreakActivity } from './intelligence.ts';
import { createInitialSeedData } from './seed.ts';
import { applyDemoUpgradeMigration } from './seedDemoUpgrade.ts';
import { computeStudentTopicMasteries } from './engine.ts';

test('Physics Ohm Law and Series/Parallel formulas are mathematically exact', () => {
  const ohm = evaluateOhmsLaw(12, 4, 3);
  assert.equal(ohm.actualValue, 3);
  assert.equal(ohm.predictionErrorPercent, 0);
  assert.equal(ohm.predictionAccuracyLabel, 'Spot on');

  const series = evaluateCircuits(12, 4, 6, 'series', 10);
  assert.equal(series.actualValue, 10);
  const parallel = evaluateCircuits(12, 6, 6, 'parallel', 3);
  assert.equal(parallel.actualValue, 3);
});

test('Math Slope, Definite Integral, Projectile, and Loop simulations are exact', () => {
  const slope = evaluateSlopeDiff(2, 3, 5, 1, 7);
  assert.equal(slope.actualValue, 7); // f'(x) = 4x + 3 -> 7

  const area = evaluateAreaCurve(3, 0, 2, 10, 8);
  assert.equal(area.actualValue, 8); // integral 0..2 of 3x^2 = 8

  const proj = evaluateProjectile(20, 45, 40.77);
  assert.ok(Math.abs(proj.actualValue - 40.77) < 0.05);

  const loop = evaluateLoopArray([4, 12, 7, 15, 3, 9], 6, 43);
  assert.equal(loop.actualValue, 43); // 12 + 7 + 15 + 9 = 43
});

test('Streak system enforces max 1 streak day per local date and idempotent XP rewards', () => {
  const db = createInitialSeedData();
  applyDemoUpgradeMigration(db);
  const student = db.students.find((s) => s.id === 'demo-btech-arjun')!;
  const beforeCount = db.streakEvents!.length;

  const first = recordStreakActivity(db, student, {
    activityType: 'lab_experiment',
    refId: 'math-slope-diff:2026-12-22',
    label: 'Slope lab',
    xpAwarded: 50,
    localDate: '2026-12-22',
  });
  const duplicate = recordStreakActivity(db, student, {
    activityType: 'lab_experiment',
    refId: 'math-slope-diff:2026-12-22',
    label: 'Slope lab duplicate',
    xpAwarded: 50,
    localDate: '2026-12-22',
  });

  assert.equal(first.recorded, true);
  assert.equal(duplicate.recorded, false);
  assert.equal(db.streakEvents!.length, beforeCount + 1);

  const streakSameDay = computeConsecutiveStreak(new Set(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-22']), '2026-12-22');
  assert.equal(streakSameDay.current, 3);
  assert.equal(streakSameDay.longest, 3);
});

test('Learning Gap Detector never marks prerequisite weak without >= 2 graded responses', () => {
  const db = createInitialSeedData();
  applyDemoUpgradeMigration(db);
  const arjun = db.students.find((s) => s.id === 'demo-btech-arjun')!;
  const masteries = computeStudentTopicMasteries(db, arjun);
  const gaps = computeLearningGaps(db, arjun, masteries);
  const intGap = gaps.find((g) => g.topicId === 'btech-integration');

  assert.ok(intGap, 'Expected Integration Techniques learning gap for Arjun demo profile');
  assert.equal(intGap!.prerequisite?.topicId, 'int-diff');
  assert.equal(intGap!.prerequisite?.status, 'insufficient_evidence');
});
