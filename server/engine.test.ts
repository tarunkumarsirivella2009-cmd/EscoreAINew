import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  binaryEntropyBits,
  computeFisherInformation,
  masteryStatusFromScore,
  predictResponseProbability,
  stepDifficulty,
  updateStudentAbility,
} from './engine.ts';

test('predictResponseProbability is bounded and equals 0.5 when theta == b', () => {
  const pEq = predictResponseProbability(0.5, 0.5, 1.4);
  assert.equal(Number(pEq.toFixed(4)), 0.5);
  assert.ok(predictResponseProbability(2.0, 0.0, 1.5) > 0.9);
  assert.ok(predictResponseProbability(-2.0, 0.0, 1.5) < 0.1);
});

test('binaryEntropyBits and Fisher Information peak at p = 0.5', () => {
  assert.equal(Number(binaryEntropyBits(0.5).toFixed(4)), 1.0);
  assert.ok(binaryEntropyBits(0.5) > binaryEntropyBits(0.9));
  assert.ok(computeFisherInformation(0.0, 0.0, 1.5) > computeFisherInformation(1.5, 0.0, 1.5));
});

test('updateStudentAbility increases on correct and decreases on wrong', () => {
  const afterRight = updateStudentAbility(0.0, 0.0, 1.4, true, false);
  const afterWrong = updateStudentAbility(0.0, 0.0, 1.4, false, false);
  assert.ok(afterRight > 0.0);
  assert.ok(afterWrong < 0.0);
});

test('masteryStatusFromScore enforces minimum evidence threshold', () => {
  assert.equal(masteryStatusFromScore(100, 1), 'More assessment needed');
  assert.equal(masteryStatusFromScore(null, 0), 'More assessment needed');
  assert.equal(masteryStatusFromScore(90, 4), 'Strong');
  assert.equal(masteryStatusFromScore(76, 4), 'Proficient');
  assert.equal(masteryStatusFromScore(58, 4), 'Needs practice');
  assert.equal(masteryStatusFromScore(35, 4), 'Weak');
});

test('stepDifficulty escalates after 2 consecutive correct and lowers after 2 wrong', () => {
  assert.equal(stepDifficulty('core', 2, 0), 'stretch');
  assert.equal(stepDifficulty('foundation', 2, 0), 'core');
  assert.equal(stepDifficulty('stretch', 0, 2), 'core');
  assert.equal(stepDifficulty('core', 0, 2), 'foundation');
  assert.equal(stepDifficulty('core', 1, 0), 'core');
});
