import productSeoEntries from "./productSeoEntries.js";

// Built once at startup: avoids re-scanning the ~14MB static entry list on
// every request.
const productSeoByKey = new Map();

for (const entry of productSeoEntries) {
  try {
    const url = new URL(entry.link);
    const companyName = decodeURIComponent(
      url.pathname.replace(/^\/listings\//, ""),
    );
    const companyType = (url.searchParams.get("companyType") || "").toLowerCase();
    productSeoByKey.set(`${companyName.toLowerCase()}|${companyType}`, entry);
  } catch {
    // skip malformed entries
  }
}

export const getProductSeoEntry = (companyName, companyType) => {
  const key = `${String(companyName || "").trim().toLowerCase()}|${String(
    companyType || "",
  )
    .trim()
    .toLowerCase()}`;
  return productSeoByKey.get(key) || null;
};
