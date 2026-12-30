import test from "node:test";
import assert from "node:assert/strict";
import Company from "../models/Company.js";
import BusinessVerificationRequest from "../models/BusinessVerificationRequest.js";
import { moveVerificationRequest } from "../controllers/verificationControllers.js";

const inDays = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);
const approved = (_id, days, extra = {}) => ({
  _id, status: "approved", paymentStatus: "paid", activeTier: "1m", verificationExpiresAt: inDays(days), ...extra,
});

// Moves OWN -> NEW and returns the result with what was written.
const move = async (t, own, target) => {
  const writes = {};
  const flags = [];
  t.mock.method(BusinessVerificationRequest, "findOne", ({ companyId }) => ({
    sort: () => ({ lean: async () => (companyId === "OWN" ? own : target) }),
  }));
  t.mock.method(BusinessVerificationRequest, "bulkWrite", async (operations) => {
    for (const { updateOne } of operations) writes[updateOne.filter._id] = updateOne.update.$set;
  });
  t.mock.method(Company, "updateMany", async (filter, change) => flags.push({ ...filter, ...change.$set }));
  return { ...(await moveVerificationRequest("OWN", "NEW")), writes, flags };
};

test("a company without a request has nothing to move", async (t) => {
  const result = await move(t, null, approved("target", 10));
  assert.equal(result.badgeMoved, false);
  assert.deepEqual([result.writes, result.flags], [{}, []]);
});

test("a live badge moves and covers every listing of the new company", async (t) => {
  const own = approved("own", 20);
  const result = await move(t, own, null);
  assert.equal(result.badgeMoved, true);
  assert.equal(result.retiredRequestId, null);
  assert.deepEqual(result.writes, { own: { companyId: "NEW" } });
  assert.deepEqual(result.flags, [
    { companyId: "NEW", isVerified: true, verificationTier: "1m", verificationExpiresAt: own.verificationExpiresAt },
  ]);
});

test("an expired or pending request moves without showing a badge", async (t) => {
  for (const own of [approved("own", -2), { _id: "own", status: "pending", paymentStatus: "not_required" }]) {
    const result = await move(t, own, null);
    assert.equal(result.writes.own.companyId, "NEW");
    assert.deepEqual(result.flags, []);
  }
});

test("two badges become one that keeps the longer time", async (t) => {
  const target = approved("target", 90, { activeTier: "1y", freePeriodGrantedAt: inDays(-5) });
  const result = await move(t, approved("own", 20), target);
  assert.equal(result.retiredRequestId, "target");
  assert.equal(result.writes.own.verificationExpiresAt, target.verificationExpiresAt);
  assert.equal(result.writes.own.freePeriodGrantedAt, target.freePeriodGrantedAt);
  assert.equal(result.writes.target.status, "rejected");
  assert.equal(result.writes.target.companyId, "OWN");
  assert.equal(result.flags[0].verificationTier, "1y");

  const shorter = await move(t, approved("own", 90), approved("target", 20));
  assert.equal("verificationExpiresAt" in shorter.writes.own, false);
});

test("an approved badge of the new company beats a request still in review", async (t) => {
  const result = await move(t, { _id: "own", status: "pending" }, approved("target", 30));
  assert.equal(result.badgeMoved, false);
  assert.equal(result.retiredRequestId, "own");
  assert.equal(result.writes.own.status, "rejected");
  assert.equal(result.flags.length, 1);

  // Linking again finds the merged request and must not bring it back.
  const again = await move(t, { _id: "own", status: "rejected" }, { _id: "target", status: "rejected" });
  assert.equal(again.badgeMoved, false);
});
