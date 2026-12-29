import assert from "node:assert/strict";
import { test } from "node:test";
import { getAqiLevel, getBestRawMetrics, getRawMetric } from "./rawMetrics.js";

const place = (cost, mbps, safety, aqi) => ({
  rawMetrics: {
    monthlyLivingCostUsd: cost,
    broadbandDownloadMbps: mbps,
    safetyIndex: safety,
    airQualityIndex: aqi,
  },
});

test("picks lowest cost and AQI, highest internet and safety", () => {
  assert.deepEqual(getBestRawMetrics([place(882, 182.58, 63.6, 36), place(1109, 89.98, 77.8, 11)]), {
    monthlyLivingCostUsd: 882,
    broadbandDownloadMbps: 183,
    safetyIndex: 78,
    airQualityIndex: 11,
  });
});

test("has no winner for ties as displayed, single values or missing data", () => {
  const best = getBestRawMetrics([place(882, 133.12, 63.6), place(882, undefined, 64), { rawMetrics: undefined }]);
  assert.deepEqual(Object.values(best), [null, null, null, null]);
});

test("reads missing values as null", () => {
  assert.equal(getRawMetric(undefined, "safetyIndex"), null);
  assert.equal(getRawMetric({ safetyIndex: null }, "safetyIndex"), null);
});

test("maps AQI band edges", () => {
  const labels = [50, 51, 100, 101, 150, 151, 200, 201, 300, 301].map((aqi) => getAqiLevel(aqi).label);
  assert.deepEqual(labels, [
    "Good", "Moderate", "Moderate", "Poor", "Poor",
    "Unhealthy", "Unhealthy", "Very unhealthy", "Very unhealthy", "Hazardous",
  ]);
});
