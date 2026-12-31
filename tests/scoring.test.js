const test = require("node:test");
const assert = require("node:assert/strict");
const {
  CRITERIA,
  computeDefaultWeights,
  computeNormalizedWeights,
  computePresetWeights,
  getRecommendedMeasures,
  calcBasinMetrics,
  computeSensitivityMatrix,
  scoreTextByCriteria,
  detectBasinName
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

test("calcBasinMetrics distinguishes assessed 0 from unassessed null", () => {
  const w = computeDefaultWeights();
  const fullScores = {};
  const zeroScores = {};
  const unassessedScores = {};
  CRITERIA.forEach(c => {
    fullScores[c.id] = 5;
    zeroScores[c.id] = 0;
    unassessedScores[c.id] = null;
  });

  const full = calcBasinMetrics({ scores: fullScores }, w);
  assert.equal(Math.round(full.totalScore), 100);
  assert.equal(full.completenessPct, 100);
  assert.equal(full.alerts.length, 4);

  const zero = calcBasinMetrics({ scores: zeroScores }, w);
  assert.equal(zero.totalScore, 0);
  assert.equal(zero.completenessPct, 100);
  assert.equal(zero.alerts[0].cls, "tag-ok");

  const unassessed = calcBasinMetrics({ scores: unassessedScores }, w);
  assert.equal(unassessed.totalScore, 0);
  assert.equal(unassessed.completenessPct, 0);

  const partial = calcBasinMetrics({ scores: { k1_1: 5, k1_2: null } }, w);
  assert.equal(Math.round(partial.totalScore), w.k1_1);
  assert.equal(partial.filledCount, 1);
});

test("getRecommendedMeasures returns default monitoring when all scores are low", () => {
  const measures = getRecommendedMeasures({ k1_1: 1, k1_2: 2 });
  assert.equal(measures.length, 1);
  assert.match(measures[0], /Ek V/);
});

test("computeSensitivityMatrix ranks basins across all 8 presets", () => {
  const high = { name: "High", scores: { k1_1: 5, k1_2: 5, k1_3: 5, k1_4: 5, k2_1: 5, k2_2: 5, k2_3: 5, k2_4: 5 } };
  const low = { name: "Low", scores: { k1_1: 1, k1_2: 1, k1_3: 1, k1_4: 1, k2_1: 1, k2_2: 1, k2_3: 1, k2_4: 1 } };
  const res = computeSensitivityMatrix([low, high]);
  assert.equal(res.presets.length, 8);
  assert.equal(res.rows[0].name, "High");
  assert.equal(res.rows[0].winCount, 8);
  assert.equal(res.rows[0].avgRank, 1);
  assert.equal(res.rows[1].name, "Low");
  assert.equal(res.rows[1].winCount, 0);
});

test("scoreTextByCriteria extracts hits, respects negation, and leaves unmatched as null", () => {
  const res = scoreTextByCriteria([
    { name: "Sakarya_NHYP.pdf", text: "NHYP kapsaminda risk altinda ve 2027 hedefe ulaşamama durumu vardir. Bozulma yoktur." }
  ]);
  assert.ok(res.scores.k2_2 >= 2);
  assert.equal(res.scores.k1_2, 0);
  assert.equal(res.scores.k3_4, null);
});

test("detectBasinName maps Turkish basin filenames to canonical basin names", () => {
  assert.equal(detectBasinName("02_Batı Karadeniz Havzası_Cilt 2.pdf"), "Batı Karadeniz Havzası");
  assert.equal(detectBasinName("1 Sakarya Havzası Yerüstü Su Kütleleri Künyesi_1.pdf"), "Sakarya Havzası");
  assert.equal(detectBasinName("11281620 - ArasÇoruh KYP SÇD Kapsam Belirleme.pdf"), "Çoruh Havzası");
  assert.equal(detectBasinName("Aras Havzası Raporu.pdf"), "Aras Havzası");
  assert.equal(detectBasinName("Politika Geliştirme ve Uluslararası İlişkiler.docx"), null);
  assert.equal(detectBasinName("0._esvmavi_belge_kilavuzu_guncel.pdf"), null);
});
