// City/ranking pictures on our S3 have a card-sized copy (max 1000 px wide, WebP) next to
// them: <folder>/card/<name>.webp. Made by the backend on upload (saveCardCopy in
// backend/config/s3Config.js) - keep both rules the same.
const OUR_S3 = "https://aws-s3-wono-files.s3.ap-south-1.amazonaws.com/";

export const cardImageUrl = (url) => {
  if (typeof url !== "string" || !url.startsWith(OUR_S3)) return url;
  const clean = url.split(/[?#]/)[0];
  if (clean.includes("/card/")) return url;
  const cut = clean.lastIndexOf("/");
  const name = clean.slice(cut + 1).replace(/\.[^./]+$/, "");
  if (!name) return url;
  return `${clean.slice(0, cut)}/card/${name}.webp`;
};
