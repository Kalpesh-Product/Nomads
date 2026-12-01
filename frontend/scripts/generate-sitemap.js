// Generates public/sitemap.xml from the existing SEO route data (src/constants/seoDetails.js)
// so it stays in sync automatically and ships with every build.
import { writeFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, resolve } from "path";
import seoEntries from "../src/constants/seoDetails.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SITE_ORIGIN = "https://wono.co";

const urls = [...new Set(
  seoEntries
    .map((entry) => entry.link)
    .filter((link) => link.startsWith(SITE_ORIGIN)),
)];

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${url.replace(/&/g, "&amp;")}</loc></url>`).join("\n")}
</urlset>
`;

writeFileSync(resolve(__dirname, "../public/sitemap.xml"), xml);
console.log(`sitemap.xml written with ${urls.length} URLs`);
