import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCuratedVisual,
  inferDiscipline,
  matchTopicSimulation,
  normalizeCacheKey,
} from './topicExplorer.ts';

test('maps Physics, Math, Chemistry, CS, and Biology topics to distinct simulations', () => {
  assert.equal(matchTopicSimulation('Total Internal Reflection', 'Physics')?.simulationId, 'total_internal_reflection');
  assert.equal(matchTopicSimulation('Optical Fibre Propagation', 'Physics')?.simulationId, 'fiber_optics');
  assert.equal(matchTopicSimulation('Semiconductor p-n Junction', 'Physics')?.simulationId, 'semiconductor_pn');
  assert.equal(matchTopicSimulation('Hall Effect', 'Physics')?.simulationId, 'hall_effect');

  assert.equal(matchTopicSimulation('Differentiation & Chain Rule', 'Mathematics')?.simulationId, 'differentiation_tangent');
  assert.equal(matchTopicSimulation('Definite Integration', 'Mathematics')?.simulationId, 'integration_area');
  assert.equal(matchTopicSimulation('Matrices and Determinants', 'Mathematics')?.simulationId, 'matrices_transform');
  assert.equal(matchTopicSimulation('Trigonometry Unit Circle', 'Mathematics')?.simulationId, 'trigonometry_unit_circle');

  assert.equal(matchTopicSimulation('Atomic Structure', 'Chemistry')?.simulationId, 'atomic_structure');
  assert.equal(matchTopicSimulation('Chemical Bonding', 'Chemistry')?.simulationId, 'chemical_bonding');
  assert.equal(matchTopicSimulation('Electrolysis of Water', 'Chemistry')?.simulationId, 'electrolysis');

  assert.equal(matchTopicSimulation('Data Structures: Stacks & Queues', 'CSE')?.simulationId, 'data_structures');
  assert.equal(matchTopicSimulation('Bubble Sort Algorithm', 'CSE')?.simulationId, 'algorithm_sorting');
  assert.equal(matchTopicSimulation('Operating Systems Process States', 'CSE')?.simulationId, 'os_process_memory');

  assert.equal(matchTopicSimulation('Human Heart Anatomy', 'Biology')?.simulationId, 'human_heart');
  assert.equal(matchTopicSimulation('Photosynthesis in Chloroplasts', 'Biology')?.simulationId, 'photosynthesis');
  assert.equal(matchTopicSimulation('Plant Cell Structure', 'Biology')?.simulationId, 'cell_structure');
});

test('never forces science/math simulations onto unrelated humanities topics', () => {
  assert.equal(matchTopicSimulation('French Revolution Causes', 'History'), null);
  assert.equal(matchTopicSimulation('Shakespeare Sonnets', 'English'), null);
  assert.equal(inferDiscipline('History', 'Mauryan Empire'), 'general');
});

test('adapts curated visual explanations to academic level and marks English fallback clearly for non-EN', () => {
  const school = buildCuratedVisual({
    cacheKey: 'k1',
    topicTitle: 'Total Internal Reflection',
    subject: 'Physics',
    unit: 'Unit 1',
    language: 'en',
    educationLevel: 'Classes 9–10',
    simulationId: 'total_internal_reflection',
  });
  const btech = buildCuratedVisual({
    cacheKey: 'k2',
    topicTitle: 'Total Internal Reflection',
    subject: 'Physics',
    unit: 'Unit 1',
    language: 'te',
    educationLevel: 'B.Tech 1st Year',
    simulationId: 'total_internal_reflection',
  });
  assert.equal(school.translationStatus, 'verified');
  assert.equal(btech.translationStatus, 'english_fallback');
  assert.ok(btech.beginnerExplanation.length > school.beginnerExplanation.length);
  assert.notEqual(
    normalizeCacheKey('Classes 9–10', 'Physics', 'Total Internal Reflection', 'en'),
    normalizeCacheKey('B.Tech 1st Year', 'Physics', 'Total Internal Reflection', 'te'),
  );
});
