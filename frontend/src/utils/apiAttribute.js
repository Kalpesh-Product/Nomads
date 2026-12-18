// Maps a Wono Filter goal-option display label (e.g. "Strong Nomad Community")
// to its camelCase API attribute key (e.g. "strongNomadCommunity"). Shared
// between AiSearchResults.jsx and AiDestinationComparisonResults.jsx.
const goalOptionToApiAttributeMap = {
  "Best for Nomads": "bestForNomads",
  "Most Affordable": "mostAffordable",
  "Safest Cities": "safestCities",
  "Easy Visa / Long Stay": "easyVisaLongStay",
  "Strong Nomad Community": "strongNomadCommunity",
  "Healthcare Friendly": "healthcareFriendly",
  "Startup / Business Opportunities": "startupBusinessOpportunities",
  "Clean Air / Environment": "cleanAirEnvironment",
  "Best Work Infrastructure": "bestWorkInfrastructure",
  "Best for Remote Work Setup": "bestForRemoteWorkSetup",
  "Best Connected Cities (Flights)": "bestConnectedCitiesFlights",
  "Fast Internet Cities": "fastInternetCities",
  "Maximum Savings": "maximumSavings",
  "Low Taxation": "lowTaxation",
  "Purchasing Power": "purchasingPower",
  "Financial Stability(Low Risk)": "financialStabilityLowRisk",
  "Startup Setup Cost": "startupSetupCost",
  "Balanced Financial Lifestyle": "balancedFinancialLifestyle",
  "Startup Ecosystems": "startupEcosystems",
  "Remote Job Opportunities": "remoteJobOpportunities",
  "Tech Talent Density": "techTalentDensity",
  "Startup Funding & Support": "startupFundingSupport",
  "Venture Capital Presence": "ventureCapitalPresence",
  "Founder Nomads": "founderNomads",
  "Balanced Career Growth": "balancedCareerGrowth",
  "Conferences & Events": "conferencesEvents",
  "Social & Party Lifestyle": "socialPartyLifestyle",
  "Chill & Wellness Lifestyle": "chillWellnessLifestyle",
  "Adventure & Exploration": "adventureExploration",
  "Solo Nomads": "soloNomads",
  "Couple - Friendly Lifestyle": "coupleFriendlyLifestyle",
  "Family - Friendly Lifestyle": "familyFriendlyLifestyle",
  "Female - Friendly Lifestyle": "femaleFriendlyLifestyle",
};

export const toApiAttribute = (goalOption = "") => {
  const normalizedGoalOption =
    typeof goalOption === "string" ? goalOption : `${goalOption || ""}`;

  if (goalOptionToApiAttributeMap[normalizedGoalOption]) {
    return goalOptionToApiAttributeMap[normalizedGoalOption];
  }

  const normalized = normalizedGoalOption
    .replace(/&/g, " ")
    .replace(/[^a-zA-Z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  if (!normalized.length) return "";

  return normalized
    .map((part, index) =>
      index === 0
        ? part.toLowerCase()
        : `${part.charAt(0).toUpperCase()}${part.slice(1).toLowerCase()}`,
    )
    .join("");
};
