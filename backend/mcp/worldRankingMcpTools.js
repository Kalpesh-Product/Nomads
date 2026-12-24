import StateWiseWeightV2 from "../models/StateWiseWeightV2.js";
import VisaRuleV2 from "../models/VisaRuleV2.js";
import {
  ATTRIBUTE_TIER_LABELS,
  FACTOR_LABELS,
  STATEWISE_WEIGHT_FORMULAS,
  getLabelForScore,
  stateWiseWeightCalculation,
} from "../controllers/stateWiseWeightCalculation.js";
import {
  normalizeCountryKey,
  normalizeVisaRequirement,
} from "../controllers/visaRuleController.js";

// ---------------------------------------------------------------------------
// WORLD RANKING TOOLS (Algo 2.0, statewiseweightsv2 only)
// Registered on the shared MCP server in visaRuleMcpTools.js. Scores come from
// the same formulas as the website (stateWiseWeightCalculation.js), and only
// active destinations are ranked because the website hides inactive ones.
// update_ranking_scores is the only tool here that writes, and it can only
// change base scores of an existing destination.
// ---------------------------------------------------------------------------
const FACTORS = Object.keys(FACTOR_LABELS);
const MIN_SCORE = 1;
const MAX_SCORE = 10;
const CATEGORIES = Object.keys(STATEWISE_WEIGHT_FORMULAS);
const DEFAULT_CATEGORY = "bestForNomads";
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
const VISA_REQUIREMENTS = VisaRuleV2.schema
  .path("requirement")
  .enumValues.filter(Boolean);

const READ_ONLY = { readOnlyHint: true, openWorldHint: false };

const destinationProperties = {
  destination: {
    type: "string",
    description: "Destination city or state (e.g. 'Bali', 'Lisbon')",
  },
  country: {
    type: "string",
    description: "Country, needed only if the destination name exists in several countries",
  },
};

const scoresSchema = (description, valueSchema) => ({
  type: "object",
  description,
  properties: Object.fromEntries(
    FACTORS.map((factor) => [
      factor,
      { ...valueSchema, description: FACTOR_LABELS[factor] },
    ]),
  ),
  additionalProperties: false,
  minProperties: 1,
});

const newScoresSchema = scoresSchema(
  "New base scores from 1 to 10. Include only the scores to change.",
  { type: "number", minimum: MIN_SCORE, maximum: MAX_SCORE },
);

export const worldRankingTools = [
  {
    name: "list_ranking_categories",
    description:
      "List the world ranking categories (Algo 2.0) with the base scores and formula weights behind each one.",
    inputSchema: { type: "object", properties: {} },
    annotations: READ_ONLY,
  },
  {
    name: "get_destination_ranking",
    description:
      "Show one destination's base scores, plus its score, label and worldwide position in the ranking categories.",
    inputSchema: {
      type: "object",
      properties: {
        ...destinationProperties,
        category: {
          type: "string",
          enum: CATEGORIES,
          description: "Return only this category (default: all categories)",
        },
      },
      required: ["destination"],
    },
    annotations: READ_ONLY,
  },
  {
    name: "search_world_ranking",
    description:
      "List the top-ranked destinations for a category, optionally filtered by continent and by visa requirement for a passport.",
    inputSchema: {
      type: "object",
      properties: {
        category: {
          type: "string",
          enum: CATEGORIES,
          default: DEFAULT_CATEGORY,
          description: `Ranking category (default: ${DEFAULT_CATEGORY})`,
        },
        continent: {
          type: "string",
          description: "Continent name, or 'World' for all (default: all)",
        },
        visaRequirement: {
          type: "string",
          enum: VISA_REQUIREMENTS,
          description: "Keep only countries with this visa requirement. Needs passport.",
        },
        passport: {
          type: "string",
          description: "Passport country for the visa filter. Needs visaRequirement.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: MAX_LIMIT,
          default: DEFAULT_LIMIT,
          description: `How many destinations to return (default: ${DEFAULT_LIMIT}, max: ${MAX_LIMIT})`,
        },
      },
    },
    annotations: READ_ONLY,
  },
  {
    name: "preview_ranking_update",
    description:
      "Dry run: show how new base scores would change a destination's category scores, labels and worldwide positions. Saves nothing. Run this and show the user the result before update_ranking_scores.",
    inputSchema: {
      type: "object",
      properties: { ...destinationProperties, scores: newScoresSchema },
      required: ["destination", "scores"],
    },
    annotations: READ_ONLY,
  },
  {
    name: "update_ranking_scores",
    description:
      "Save new base scores for one existing destination in statewiseweightsv2. Changes live rankings immediately. Needs the current values from preview_ranking_update, and is rejected if they are out of date.",
    inputSchema: {
      type: "object",
      properties: {
        ...destinationProperties,
        scores: newScoresSchema,
        expectedCurrentScores: scoresSchema(
          "The expectedCurrentScores returned by preview_ranking_update, for the same scores.",
          { type: ["number", "null"] },
        ),
      },
      required: ["destination", "scores", "expectedCurrentScores"],
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
];

const jsonResult = (data) => ({
  content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
});

const clean = (value) => String(value ?? "").trim();

const requireCategory = (category) => {
  if (!CATEGORIES.includes(category)) {
    throw new Error(
      `Unknown category "${category}". Use one of: ${CATEGORIES.join(", ")}.`,
    );
  }
  return category;
};

const loadDestinations = async () => {
  const docs = await StateWiseWeightV2.find()
    .select("continent country state title rank isActive weight updatedAt")
    .lean();
  return docs.map((doc) => ({
    ...doc,
    scores: stateWiseWeightCalculation(doc.weight),
  }));
};

// Same order as the website: category score first, saved rank breaks ties.
const sortByCategory = (destinations, category) =>
  [...destinations].sort((a, b) => {
    const scoreDiff = b.scores[category] - a.scores[category];
    if (Math.abs(scoreDiff) > 0.0001) return scoreDiff;
    return (a.rank ?? 9999) - (b.rank ?? 9999);
  });

const listRankingCategories = () =>
  jsonResult({
    count: CATEGORIES.length,
    categories: CATEGORIES.map((category) => ({
      category,
      labelsBestToWorst: ATTRIBUTE_TIER_LABELS[category],
      formula: Object.entries(STATEWISE_WEIGHT_FORMULAS[category]).map(
        ([factor, weight]) => ({
          factor,
          name: FACTOR_LABELS[factor] || factor,
          weight,
        }),
      ),
    })),
  });

// Returns { match } for exactly one destination, otherwise { notFound }.
const findDestination = (all, args) => {
  const destination = clean(args.destination);
  const country = clean(args.country);
  if (!destination) throw new Error("destination is required.");

  const key = normalizeCountryKey(destination);
  const inCountry = country
    ? all.filter(
        (item) => normalizeCountryKey(item.country) === normalizeCountryKey(country),
      )
    : all;
  const matches = inCountry.filter((item) => normalizeCountryKey(item.state) === key);

  if (matches.length === 1) return { match: matches[0] };

  const options = matches.length
    ? matches
    : inCountry.filter((item) => key && normalizeCountryKey(item.state).includes(key));
  return {
    notFound: {
      found: false,
      message: matches.length
        ? `"${destination}" matches several destinations. Give the country too.`
        : `No destination found for "${destination}"${country ? ` in ${country}` : ""}.`,
      suggestions: options
        .slice(0, 10)
        .map((item) => ({ destination: item.state, country: item.country })),
    },
  };
};

const getDestinationRanking = async (args) => {
  const categories = args.category ? [requireCategory(args.category)] : CATEGORIES;
  const all = await loadDestinations();
  const { match, notFound } = findDestination(all, args);
  if (notFound) return jsonResult(notFound);

  const active = all.filter((item) => item.isActive === true);
  const isRanked = match.isActive === true;

  return jsonResult({
    found: true,
    destination: match.state,
    title: match.title,
    country: match.country,
    continent: match.continent,
    isActive: isRanked,
    ...(isRanked
      ? { rankedDestinations: active.length }
      : { note: "Inactive: hidden on the website, so it has no position." }),
    updatedAt: match.updatedAt,
    baseScores: Object.fromEntries(
      FACTORS.map((factor) => [factor, match.weight?.[factor] ?? null]),
    ),
    categories: categories.map((category) => ({
      category,
      score: match.scores[category],
      label: getLabelForScore(category, match.scores[category]),
      worldPosition: isRanked
        ? sortByCategory(active, category).indexOf(match) + 1
        : null,
    })),
  });
};

const loadVisaRulesByCountry = async (passport, requirement) => {
  const passportKey = normalizeCountryKey(passport);
  const rules = await VisaRuleV2.find({ requirement }).lean();
  return new Map(
    rules
      .filter(
        (rule) =>
          (rule.normalizedPassport || normalizeCountryKey(rule.passport)) ===
          passportKey,
      )
      .map((rule) => [
        rule.normalizedDestination || normalizeCountryKey(rule.destination),
        rule,
      ]),
  );
};

const searchWorldRanking = async (args) => {
  const category = requireCategory(args.category || DEFAULT_CATEGORY);
  const continent = clean(args.continent);
  const passport = clean(args.passport);
  const visaRequirement = normalizeVisaRequirement(args.visaRequirement);
  const limit = args.limit ?? DEFAULT_LIMIT;

  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new Error(`limit must be a whole number from 1 to ${MAX_LIMIT}.`);
  }
  if (Boolean(passport) !== Boolean(visaRequirement)) {
    throw new Error("Give passport and visaRequirement together, or neither.");
  }
  if (visaRequirement && !VISA_REQUIREMENTS.includes(visaRequirement)) {
    throw new Error(
      `Unknown visaRequirement "${args.visaRequirement}". Use one of: ${VISA_REQUIREMENTS.join(", ")}.`,
    );
  }

  let results = (await loadDestinations()).filter((item) => item.isActive === true);

  if (continent && continent.toLowerCase() !== "world") {
    const continents = [...new Set(results.map((item) => item.continent))].sort();
    results = results.filter(
      (item) => clean(item.continent).toLowerCase() === continent.toLowerCase(),
    );
    if (!results.length) {
      throw new Error(
        `No active destinations for continent "${continent}". Available: ${continents.join(", ")}.`,
      );
    }
  }

  let visaRules = null;
  if (visaRequirement) {
    visaRules = await loadVisaRulesByCountry(passport, visaRequirement);
    results = results.filter((item) =>
      visaRules.has(normalizeCountryKey(item.country)),
    );
  }

  return jsonResult({
    category,
    continent: continent || "World",
    ...(visaRequirement ? { passport, visaRequirement } : {}),
    totalMatches: results.length,
    results: sortByCategory(results, category)
      .slice(0, limit)
      .map((item, index) => ({
        position: index + 1,
        destination: item.state,
        country: item.country,
        continent: item.continent,
        score: item.scores[category],
        label: getLabelForScore(category, item.scores[category]),
        ...(visaRules
          ? {
              visaDurationDays:
                visaRules.get(normalizeCountryKey(item.country)).durationDays ?? null,
            }
          : {}),
      })),
  });
};

const parseNewScores = (scores) => {
  if (!scores || typeof scores !== "object" || Array.isArray(scores)) {
    throw new Error("scores must be an object, for example { internet: 8 }.");
  }
  const entries = Object.entries(scores);
  if (!entries.length) throw new Error("Give at least one score to change.");
  for (const [factor, value] of entries) {
    if (!FACTORS.includes(factor)) {
      throw new Error(`Unknown score "${factor}". Use one of: ${FACTORS.join(", ")}.`);
    }
    if (!Number.isFinite(value) || value < MIN_SCORE || value > MAX_SCORE) {
      throw new Error(`${factor} must be a number from ${MIN_SCORE} to ${MAX_SCORE}.`);
    }
  }
  return entries;
};

const previewRankingUpdate = async (args) => {
  const entries = parseNewScores(args.scores);
  const all = await loadDestinations();
  const { match, notFound } = findDestination(all, args);
  if (notFound) return jsonResult(notFound);

  const weight = { ...match.weight, ...Object.fromEntries(entries) };
  const updated = { ...match, weight, scores: stateWiseWeightCalculation(weight) };
  const isRanked = match.isActive === true;
  const activeBefore = all.filter((item) => item.isActive === true);
  const activeAfter = activeBefore.map((item) => (item === match ? updated : item));
  const positionOf = (list, item, category) =>
    isRanked ? sortByCategory(list, category).indexOf(item) + 1 : null;

  return jsonResult({
    found: true,
    saved: false,
    destination: match.state,
    country: match.country,
    isActive: isRanked,
    scoreChanges: entries.map(([factor, proposed]) => {
      const current = match.weight?.[factor] ?? null;
      return { factor, current, proposed, changed: current !== proposed };
    }),
    affectedCategories: CATEGORIES.filter(
      (category) => updated.scores[category] !== match.scores[category],
    ).map((category) => ({
      category,
      scoreBefore: match.scores[category],
      scoreAfter: updated.scores[category],
      labelBefore: getLabelForScore(category, match.scores[category]),
      labelAfter: getLabelForScore(category, updated.scores[category]),
      worldPositionBefore: positionOf(activeBefore, match, category),
      worldPositionAfter: positionOf(activeAfter, updated, category),
    })),
    expectedCurrentScores: Object.fromEntries(
      entries.map(([factor]) => [factor, match.weight?.[factor] ?? null]),
    ),
  });
};

const updateRankingScores = async (args) => {
  const entries = parseNewScores(args.scores);
  const expected = args.expectedCurrentScores ?? {};
  for (const [factor] of entries) {
    const value = expected[factor];
    if (value !== null && !Number.isFinite(value)) {
      throw new Error(
        `expectedCurrentScores.${factor} is missing. Run preview_ranking_update first.`,
      );
    }
  }
  if (entries.every(([factor, value]) => expected[factor] === value)) {
    throw new Error("Nothing to change: the new scores equal the current scores.");
  }

  const { match, notFound } = findDestination(await loadDestinations(), args);
  if (notFound) throw new Error(`${notFound.message} Nothing was saved.`);

  // The old values are part of the filter, so the check and the write are one
  // atomic step: a change made since the preview means nothing is matched.
  const filter = { _id: match._id };
  const changes = {};
  for (const [factor, value] of entries) {
    filter[`weight.${factor}`] = expected[factor];
    changes[`weight.${factor}`] = value;
  }
  const result = await StateWiseWeightV2.updateOne(
    filter,
    { $set: changes },
    { runValidators: true },
  );
  if (result.matchedCount !== 1) {
    throw new Error(
      "Nothing was saved: the current scores differ from expectedCurrentScores. Run preview_ranking_update again.",
    );
  }

  return jsonResult({
    success: true,
    destination: match.state,
    country: match.country,
    previousScores: Object.fromEntries(
      entries.map(([factor]) => [factor, expected[factor]]),
    ),
    newScores: Object.fromEntries(entries),
  });
};

const handlers = {
  list_ranking_categories: listRankingCategories,
  get_destination_ranking: getDestinationRanking,
  search_world_ranking: searchWorldRanking,
  preview_ranking_update: previewRankingUpdate,
  update_ranking_scores: updateRankingScores,
};

export const isWorldRankingTool = (name) => Object.hasOwn(handlers, name);

export const callWorldRankingTool = (name, args) => handlers[name](args ?? {});
