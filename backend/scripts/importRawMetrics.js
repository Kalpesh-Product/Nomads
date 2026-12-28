import assert from "node:assert/strict";
import mongoose from "mongoose";
import { config } from "dotenv";
import ExcelJS from "exceljs";
import StateWiseWeightV2 from "../models/StateWiseWeightV2.js";

config({ override: true });

const XLSX_PATH = process.argv[2];
if (!XLSX_PATH) {
  console.error("Usage: node scripts/importRawMetrics.js <path-to-xlsx>");
  process.exit(1);
}

const COLUMNS = {
  AQI: { key: "airQualityIndex", max: 500 },
  "Cost of Living ($)": { key: "monthlyLivingCostUsd", max: 20000 },
  "Safety Index": { key: "safetyIndex", max: 100 },
  "Internet Download Speed (Mbps)": { key: "broadbandDownloadMbps", max: 10000 },
};

// Sheet name -> name stored in statewiseweightsv2.
const DESTINATION_ALIASES = { "Surigao del Norte": "Surigao" };

const run = async () => {
  if (!process.env.MONGO_URL) throw new Error("MONGO_URL is required");

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(XLSX_PATH);
  const sheet = workbook.worksheets[0];

  const columnOf = {};
  sheet.getRow(1).eachCell((cell, col) => {
    columnOf[cell.text.trim()] = col;
  });
  for (const header of ["Destination", "Country", ...Object.keys(COLUMNS)]) {
    if (!columnOf[header]) throw new Error(`Missing column "${header}"`);
  }

  await mongoose.connect(process.env.MONGO_URL);
  const docs = await StateWiseWeightV2.find({}, "country state").lean();
  const idByName = new Map(docs.map((d) => [`${d.state}|${d.country}`, d._id]));

  const errors = [];
  const missing = [];
  const metricsById = new Map();

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const text = (header) => row.getCell(columnOf[header]).text.trim();
    const name = text("Destination");
    if (!name) return;

    const id = idByName.get(`${DESTINATION_ALIASES[name] ?? name}|${text("Country")}`);
    if (!id) return errors.push(`Row ${rowNumber}: "${name}" is not in the database`);
    if (metricsById.has(String(id))) return errors.push(`Row ${rowNumber}: duplicate "${name}"`);

    // Kept hidden outside nomads_local until usage rights are confirmed.
    const rawMetrics = { researchOnly: true };
    for (const [header, { key, max }] of Object.entries(COLUMNS)) {
      const cell = text(header);
      const value = Number(cell);
      // None of these can really be 0, so 0 means "no reading".
      if (["", "N/A"].includes(cell) || value === 0) missing.push(`${name}: ${header} (${cell || "blank"})`);
      else if (!(value > 0 && value <= max)) errors.push(`Row ${rowNumber}: ${name} ${header} = "${cell}"`);
      else rawMetrics[key] = value;
    }
    metricsById.set(String(id), rawMetrics);
  });

  if (errors.length) throw new Error(`Nothing was saved:\n${errors.join("\n")}`);

  const result = await StateWiseWeightV2.bulkWrite(
    [...metricsById].map(([_id, rawMetrics]) => ({
      updateOne: { filter: { _id }, update: { $set: { rawMetrics } } },
    })),
  );
  assert.equal(result.matchedCount, metricsById.size);

  console.log(`Database: ${mongoose.connection.name}`);
  console.log(`Updated: ${result.modifiedCount} of ${docs.length} destinations`);
  console.log(`Left empty (${missing.length}):\n${missing.join("\n")}`);
};

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.connection.close());
