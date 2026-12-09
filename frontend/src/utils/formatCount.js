export default function formatCount(value) {
  const count = Number(value) || 0;
  if (count < 1000) return String(count);
  const divisor = count < 1_000_000 ? 1000 : 1_000_000;
  const suffix = count < 1_000_000 ? "K" : "M";
  const short = (count / divisor).toFixed(1).replace(/\.0$/, "");
  return `${short}${suffix}`;
}
