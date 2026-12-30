const SITE_ORIGIN = "https://wono.co";
// shortcut: below this a category page is too thin to stand alone and defers to
// its destination page; revisit once Search Console shows how thin pages perform.
const MIN_LISTINGS = 3;

const CATEGORY_LABELS = {
  coworking: "Coworking Spaces",
  coliving: "Coliving Spaces",
  hostel: "Hostels",
  cafe: "Cafes",
  meetingroom: "Meeting Rooms",
};

const encode = (value = "") =>
  encodeURIComponent(String(value).trim().toLowerCase());

export const buildListingPath = ({ companyName, companyType }) =>
  `/listings/${encodeURIComponent(companyName || "")}${
    companyType ? `?companyType=${encodeURIComponent(companyType)}` : ""
  }`;

export const buildCategoryPath = ({ country, state, category }) =>
  `/listings-list?country=${encode(country)}&location=${encode(state)}&category=${encode(category)}`;

export const buildCategorySeo = (category, listings = []) => {
  const label = CATEGORY_LABELS[category];
  const matches = listings.filter((item) => item.companyType === category);
  if (!label || matches.length < MIN_LISTINGS) return null;

  const { country, state } = matches[0];
  return {
    title: `${label} in ${state}, ${country} | WONO`,
    description: `Compare ${matches.length} ${label.toLowerCase()} in ${state}, ${country} for remote work. See ratings, locations and inclusions, then enquire on WONO.`,
    link: `${SITE_ORIGIN}${buildCategoryPath({ country, state, category })}`,
  };
};
