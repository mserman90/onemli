const test = require("node:test");
const assert = require("node:assert/strict");
const {
  CRITERIA,
  computeDefaultWeights,
  computeNormalizedWeights,
  computePresetWeights,
  getRecommendedMeasures,
  calcBasinMetrics
} = require("../scoring.js");

test("default weights sum to 100 across 16 criteria", () => {
  const w = computeDefaultWeights();
  assert.equal(CRITERIA.length, 16);
  const sum = Object.values(w).reduce((a, b) => a + b, 0);
  assert.equal(sum, 100);
});

test("computeNormalizedWeights scales arbitrary positive weights to 100", () => {
  const w = computeDefaultWeights();
  w.k1_2 = 30;
  w.k2_1 = 25;
  const norm = computeNormalizedWeights(w);
  const sum = Object.values(norm).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 100) < 0.05);
});

test("computeNormalizedWeights returns null when all weights are zero", () => {
  const zero = {};
  CRITERIA.forEach(c => { zero[c.id] = 0; });
  assert.equal(computeNormalizedWeights(zero), null);
});

test("computePresetWeights prioritizes drinking water in drinking mode", () => {
  const balanced = computePresetWeights("balanced");
  const drinking = computePresetWeights("drinking");
  assert.ok(drinking.k1_4 > balanced.k1_4);
  const sum = Object.values(drinking).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 100) < 0.05);
});

test("calcBasinMetrics computes 100 for all-5 scores and 0 for all-0 scores", () => {
  const w = computeDefaultWeights();
  const fullScores = {};
  const emptyScores = {};
  CRITERIA.forEach(c => {
    fullScores[c.id] = 5;
    emptyScores[c.id] = 0;
  });

  const full = calcBasinMetrics({ scores: fullScores }, w);
  assert.equal(Math.round(full.totalScore), 100);
  assert.equal(full.completenessPct, 100);
  assert.equal(full.alerts.length, 4);

  const empty = calcBasinMetrics({ scores: emptyScores }, w);
  assert.equal(empty.totalScore, 0);
  assert.equal(empty.completenessPct, 0);
  assert.equal(empty.alerts[0].cls, "tag-ok");
});

test("getRecommendedMeasures returns default monitoring when all scores are low", () => {
  const measures = getRecommendedMeasures({ k1_1: 1, k1_2: 2 });
  assert.equal(measures.length, 1);
  assert.match(measures[0], /Ek V/);
});
