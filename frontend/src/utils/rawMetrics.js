// Which direction is better for each measurement.
const LOWER_IS_BETTER = {
  monthlyLivingCostUsd: true,
  broadbandDownloadMbps: false,
  safetyIndex: false,
  airQualityIndex: true,
};

// US EPA AQI bands. "Poor" is short for "Unhealthy for sensitive groups".
const AQI_LEVELS = [
  { max: 50, label: "Good", color: "text-green-700" },
  { max: 100, label: "Moderate", color: "text-amber-700" },
  { max: 150, label: "Poor", color: "text-orange-700" },
  { max: 200, label: "Unhealthy", color: "text-red-700" },
  { max: 300, label: "Very unhealthy", color: "text-purple-700" },
  { max: Infinity, label: "Hazardous", color: "text-rose-900" },
];

export const getRawMetric = (metrics, key) => {
  const value = metrics?.[key];
  return value != null && Number.isFinite(Number(value)) ? Math.round(Number(value)) : null;
};

export const getAqiLevel = (aqi) => AQI_LEVELS.find(({ max }) => aqi <= max);

// Best displayed value per measurement. Ties and single values have no winner.
export const getBestRawMetrics = (destinations) =>
  Object.fromEntries(
    Object.entries(LOWER_IS_BETTER).map(([key, lowerIsBetter]) => {
      const values = destinations
        .map(({ rawMetrics }) => getRawMetric(rawMetrics, key))
        .filter((value) => value !== null);
      const best = lowerIsBetter ? Math.min(...values) : Math.max(...values);
      const isUnique = values.filter((value) => value === best).length === 1;
      return [key, values.length > 1 && isUnique ? best : null];
    }),
  );
