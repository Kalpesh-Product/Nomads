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
// WORLD RANKING TOOLS (Algo 2.0, statewiseweightsv2 only) - READ-ONLY
// Registered on the shared MCP server in visaRuleMcpTools.js. Scores come from
// the same formulas as the website (stateWiseWeightCalculation.js), and only
// active destinations are ranked because the website hides inactive ones.
// ---------------------------------------------------------------------------
const CATEGORIES = Object.keys(STATEWISE_WEIGHT_FORMULAS);
const DEFAULT_CATEGORY = "bestForNomads";
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
const VISA_REQUIREMENTS = VisaRuleV2.schema
  .path("requirement")
  .enumValues.filter(Boolean);

const READ_ONLY = { readOnlyHint: true, openWorldHint: false };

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
        destination: {
          type: "string",
          description: "Destination city or state (e.g. 'Bali', 'Lisbon')",
        },
        country: {
          type: "string",
          description: "Country, needed only if the destination name exists in several countries",
        },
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

const getDestinationRanking = async (args) => {
  const destination = clean(args.destination);
  const country = clean(args.country);
  if (!destination) throw new Error("destination is required.");
  const categories = args.category ? [requireCategory(args.category)] : CATEGORIES;

  const all = await loadDestinations();
  const key = normalizeCountryKey(destination);
  const inCountry = country
    ? all.filter(
        (item) => normalizeCountryKey(item.country) === normalizeCountryKey(country),
      )
    : all;
  const matches = inCountry.filter((item) => normalizeCountryKey(item.state) === key);

  if (matches.length !== 1) {
    const options = matches.length
      ? matches
      : inCountry.filter(
          (item) => key && normalizeCountryKey(item.state).includes(key),
        );
    return jsonResult({
      found: false,
      message: matches.length
        ? `"${destination}" matches several destinations. Give the country too.`
        : `No destination found for "${destination}"${country ? ` in ${country}` : ""}.`,
      suggestions: options
        .slice(0, 10)
        .map((item) => ({ destination: item.state, country: item.country })),
    });
  }

  const [match] = matches;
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
      Object.keys(FACTOR_LABELS).map((factor) => [
        factor,
        match.weight?.[factor] ?? null,
      ]),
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

const handlers = {
  list_ranking_categories: listRankingCategories,
  get_destination_ranking: getDestinationRanking,
  search_world_ranking: searchWorldRanking,
};

export const isWorldRankingTool = (name) => Object.hasOwn(handlers, name);

export const callWorldRankingTool = (name, args) => handlers[name](args ?? {});
