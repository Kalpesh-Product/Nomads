// Ranking data and listings name these places differently; without this the
// ranked card opens an empty destination page.
const COUNTRY_ALIASES = {
  uae: "united arab emirates",
  "bosnia & herzegovina": "bosnia and herzegovina",
};

const STATE_ALIASES = {
  "poland|krakow": "kraków",
  "philippines|surigao": "surigao del norte",
  "brazil|florianopolis": "santa catarina",
  "australia|queensland": "gold coast",
  "new zealand|queenstown": "otago region",
};

// Returns the corrected query string, or null when it is already right.
export const resolveDestinationSearch = (search = "") => {
  const params = new URLSearchParams(search);
  const country = params.get("country")?.trim().toLowerCase() || "";
  const resolvedCountry = COUNTRY_ALIASES[country] || country;
  let changed = resolvedCountry !== country;
  if (changed) params.set("country", resolvedCountry);

  for (const key of ["state", "location"]) {
    const state = params.get(key)?.trim().toLowerCase();
    const resolvedState = STATE_ALIASES[`${resolvedCountry}|${state}`];
    if (resolvedState) {
      params.set(key, resolvedState);
      changed = true;
    }
  }

  return changed ? `?${params.toString()}` : null;
};

// Pages read breadcrumbFilters before the URL, so it needs the same correction.
export const resolveDestinationState = (state, resolvedSearch) => {
  if (!state?.breadcrumbFilters) return state;

  const params = new URLSearchParams(resolvedSearch);
  return {
    ...state,
    breadcrumbFilters: {
      ...state.breadcrumbFilters,
      country: params.get("country"),
      location: params.get("state") || params.get("location"),
    },
  };
};
