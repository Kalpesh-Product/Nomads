import test from "node:test";
import assert from "node:assert/strict";
import StateWiseWeightV2 from "../models/StateWiseWeightV2.js";
import { bulkUpdateStateWiseWeightV2RawMetrics } from "../controllers/stateWiseWeightV2Controller.js";

const A = "a".repeat(24);
const B = "b".repeat(24);
const MISSING = "c".repeat(24);
const HEADER =
  "\uFEFF_id,Destination,Cost of Living ($),Internet Download Speed (Mbps),Safety Index,AQI";

const upload = async (t, lines, { dryRun = false } = {}) => {
  const written = [];
  t.mock.method(StateWiseWeightV2, "find", () => ({
    lean: async () => [
      {
        _id: A,
        state: "Bangkok",
        rawMetrics: { monthlyLivingCostUsd: 882, broadbandDownloadMbps: 183, safetyIndex: 63.6, airQualityIndex: 36 },
      },
      { _id: B, state: "Dakar" },
    ],
  }));
  t.mock.method(StateWiseWeightV2, "bulkWrite", async (operations) => {
    written.push(...operations);
    return { modifiedCount: operations.length };
  });
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await bulkUpdateStateWiseWeightV2RawMetrics(
    { file: { buffer: Buffer.from([HEADER, ...lines].join("\r\n")) }, query: dryRun ? { dryRun: "true" } : {} },
    res,
    (error) => { throw error; },
  );
  return { ...res, written };
};

test("dry run reports changes and writes nothing", async (t) => {
  const { body, written } = await upload(t, [`${A},Bangkok,900,183,63.6,36`, `${MISSING},Nowhere,1,1,1,1`], { dryRun: true });
  assert.deepEqual(body.preview[0].changedFields, [
    { field: "monthlyLivingCostUsd", oldValue: 882, newValue: 900 },
  ]);
  assert.deepEqual(body.notFound, [{ rowNumber: 3, id: MISSING }]);
  assert.equal(written.length, 0);
});

test("saves numbers, clears N/A, keeps blanks and writes only rawMetrics", async (t) => {
  const { body, written } = await upload(t, [`${A},Bangkok,,N/A,70,36`, `${B},Dakar,1223,N/A,N/A,68`]);
  assert.equal(body.modifiedCount, 2);
  assert.deepEqual(written.map((op) => op.updateOne.update), [
    { $unset: { "rawMetrics.broadbandDownloadMbps": "" }, $set: { "rawMetrics.safetyIndex": 70 } },
    { $set: { "rawMetrics.monthlyLivingCostUsd": 1223, "rawMetrics.airQualityIndex": 68 } },
  ]);
});

test("rejects rows with bad values, bad ids and duplicates", async (t) => {
  const { statusCode, body, written } = await upload(t, [
    `${A},Bangkok,900,183,120,36`,
    `${B},Dakar,1223,N/A,N/A,0`,
    "nope,X,1,1,1,1",
    `${A},Bangkok,"$1,109",183,60,36`,
  ]);
  assert.equal(statusCode, 400);
  assert.deepEqual(body.rowErrors.map((entry) => entry.rowNumber), [2, 3, 4, 5]);
  assert.equal(written.length, 0);
});

test("uses the first of two rows with the same _id", async (t) => {
  const { body } = await upload(t, [`${A},Bangkok,900,,,`, `${A},Bangkok,950,,,`]);
  assert.equal(body.preview[0].changedFields[0].newValue, 900);
  assert.match(body.rowErrors[0].reason, /Duplicate/);
});
