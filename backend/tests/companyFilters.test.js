import test from "node:test";
import assert from "node:assert/strict";
import Company from "../models/Company.js";
import Review from "../models/Reviews.js";
import PointOfContact from "../models/PointOfContact.js";
import NomadUser from "../models/NomadUser.js";
import { getCompaniesData, getCompaniesDataMaster } from "../controllers/compayControllers.js";

const response = () => ({
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});
const next = (error) => { throw error; };

const mockFind = (t) => {
  const calls = {};
  const chain = { lean: () => chain, select: () => chain, exec: async () => [] };
  t.mock.method(Company, "find", (filter, fields) => {
    Object.assign(calls, { filter, fields });
    return chain;
  });
  const empty = { lean: () => Object.assign(Promise.resolve([]), { select: async () => [] }) };
  t.mock.method(Review, "find", () => empty);
  t.mock.method(PointOfContact, "find", () => empty);
  t.mock.method(NomadUser, "aggregate", async () => []);
  return calls;
};

test("companies filters in the query, ignoring case and matching text literally", async (t) => {
  const calls = mockFind(t);
  await getCompaniesData(
    { query: { type: "CoWorking", country: "south africa", state: "St. (X)" } }, response(), next,
  );
  assert.deepEqual(calls.filter.companyType, { $ne: "privatestay", $eq: "coworking" });
  assert.ok(calls.filter.country.test("South Africa"));
  assert.ok(!calls.filter.country.test("South Africa 2"));
  assert.ok(calls.filter.state.test("st. (x)"));
  assert.ok(!calls.filter.state.test("Stx (X)"));
});

test("companies ignores a country sent without a state, as before", async (t) => {
  const calls = mockFind(t);
  await getCompaniesData({ query: { country: "India" } }, response(), next);
  assert.deepEqual(calls.filter, { isActive: true, companyType: { $ne: "privatestay" } });
});

test("the master list is unchanged without filters and narrow with them", async (t) => {
  const calls = mockFind(t);
  await getCompaniesDataMaster({ query: {} }, response(), next);
  assert.deepEqual(calls.filter, { isActive: true, companyType: { $ne: "privatestay" } });
  assert.ok(!calls.fields.includes("logo"));

  await getCompaniesDataMaster({ query: { country: "Spain", type: "hostel" } }, response(), next);
  assert.equal(calls.filter.country, "Spain");
  assert.equal(calls.filter.companyType.$eq, "hostel");
  assert.ok(calls.fields.includes("logo"));
});
