import test from "node:test";
import assert from "node:assert/strict";
import PointOfContact from "../models/PointOfContact.js";
import Company from "../models/Company.js";
import { getPocCounts, getPocDetails } from "../controllers/pocControllers.js";

const response = () => ({
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});
const next = (error) => { throw error; };

const mockPaged = (t, total) => {
  const calls = {};
  const chain = { lean: async () => [{ _id: "1" }] };
  for (const step of ["sort", "skip", "limit", "select", "populate"]) {
    chain[step] = (value) => { calls[step] = value; return chain; };
  }
  t.mock.method(PointOfContact, "find", (filter) => { calls.filter = filter; return chain; });
  t.mock.method(PointOfContact, "countDocuments", async () => total);
  t.mock.method(PointOfContact, "distinct", async () => ["a", "b", null]);
  return calls;
};

test("without page the endpoint still returns the full array", async (t) => {
  t.mock.method(PointOfContact, "find", (filter) => {
    assert.deepEqual(filter, { companyId: "C1" });
    return { populate: async () => [{ _id: "1" }] };
  });
  const res = response();
  await getPocDetails({ query: { companyId: "C1" } }, res, next);
  assert.deepEqual(res.body, [{ _id: "1" }]);
});

test("pages carry hasMore, and only page 1 carries counts", async (t) => {
  const calls = mockPaged(t, 60);
  const first = response();
  await getPocDetails({ query: { page: "1" } }, first, next);
  assert.equal(first.body.hasMore, true);
  assert.deepEqual(first.body.counts, { pocs: 60, companies: 2 });

  const last = response();
  await getPocDetails({ query: { page: "3", limit: "25" } }, last, next);
  assert.equal(calls.skip, 50);
  assert.equal(last.body.hasMore, false);
  assert.equal(last.body.counts, undefined);
});

test("counts expose only creation time and count", async (t) => {
  const rows = [{ createdAt: new Date(0), count: 3 }];
  t.mock.method(PointOfContact, "aggregate", async (pipeline) => {
    assert.deepEqual(pipeline.at(-1), { $project: { _id: 0, createdAt: "$_id", count: 1 } });
    return rows;
  });
  const res = response();
  await getPocCounts({}, res, next);
  assert.deepEqual(res.body, rows);
});

test("limit is capped and search text is matched literally", async (t) => {
  const calls = mockPaged(t, 1);
  t.mock.method(Company, "find", () => ({ distinct: async () => ["c1"] }));
  await getPocDetails({ query: { page: "1", limit: "9999", search: "a.b(" } }, response(), next);
  assert.equal(calls.limit, 100);
  assert.equal(calls.filter.$or[0].name.source, "a\\.b\\(");
  assert.deepEqual(calls.filter.$or[3], { company: { $in: ["c1"] } });
});
