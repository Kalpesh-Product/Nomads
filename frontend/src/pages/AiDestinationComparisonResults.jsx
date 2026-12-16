import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { FaSyncAlt } from "react-icons/fa";
import axios from "../utils/axios";
import { toApiAttribute } from "../utils/apiAttribute";

const DEFAULT_PASSPORT_COUNTRY = "India";
const MIN_COMPARISON_DESTINATIONS = 2;

// Sheet spec: "Bar colours: Red <40% | Yellow 40-<75% | Green >=75%"
// (percentages of the raw 0-10 factor/attribute score).
const getBarColor = (scoreOutOf10) => {
  const percent = Number(scoreOutOf10) * 10;
  if (!Number.isFinite(percent)) return "#cbd5e1";
  if (percent < 40) return "#ef4444";
  if (percent < 75) return "#facc15";
  return "#22c55e";
};

const fmtPercent = (scoreOutOf10) => {
  const percent = Number(scoreOutOf10) * 10;
  return Number.isFinite(percent) ? `${Math.round(percent)}%` : "-";
};

const getDestinationName = (destination = {}) =>
  destination.title || destination.city || destination.state || "-";

const getFactorValue = (destination, label) => {
  const stat =
    (destination.quickStats || []).find((item) => item.label === label) ||
    (destination.additionalFactors || []).find((item) => item.label === label);
  return Number(stat?.value ?? 0);
};

const ScoreBar = ({ value, label, className }) => (
  <div
    role="meter"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={10}
    aria-valuenow={value}
    className={`w-full overflow-hidden rounded-full bg-slate-100 ${className}`}
  >
    <div
      className="h-full rounded-full"
      style={{ width: fmtPercent(value), backgroundColor: getBarColor(value) }}
    />
  </div>
);

const DESTINATION_CARD_WIDTH_CLASSES = {
  3: "[@container(min-width:48rem)]:basis-[calc((100%-2rem)/3)]",
  4: "[@container(min-width:64rem)]:basis-[calc((100%-3rem)/4)]",
};

const DestinationCards = ({ destinations }) => (
  <section aria-label="Destination scores" className="[container-type:inline-size]">
    <div className="flex flex-wrap justify-center gap-4">
      {destinations.map((destination) => {
        const imageUrl = Array.isArray(destination.imageUrl)
          ? destination.imageUrl[0]
          : destination.imageUrl;
        const factors = [
          ...(destination.quickStats || []),
          ...(destination.additionalFactors || []),
        ];
        return (
          <article
            key={destination._id}
            className={`flex min-w-0 basis-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm [@container(min-width:32rem)]:basis-[calc((100%-1rem)/2)] ${DESTINATION_CARD_WIDTH_CLASSES[destinations.length] ?? ""}`}
          >
            <div className="h-40 shrink-0 bg-slate-100">
              {imageUrl && <img src={imageUrl} alt="" className="h-full w-full object-cover" />}
            </div>
            <div className="flex flex-1 flex-col p-4">
              <h2 className="break-words text-base font-semibold text-black/90">
                {getDestinationName(destination)}
              </h2>
              <p className="break-words text-xs text-slate-500">
                {destination.country || "-"}, {destination.continent || "-"}
              </p>
              <div className="mt-auto pt-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-slate-500">
                  <span>World {destination.worldRank ? `#${destination.worldRank}` : "-"}</span>
                  <span aria-hidden="true">·</span>
                  <span>Geo {destination.scopeRank ? `#${destination.scopeRank}` : "-"}</span>
                </div>
                <ScoreBar value={destination.overallScore} label="Overall score" className="mt-3 h-2" />
                {destination.label && (
                  <p className="mt-1.5 break-words text-xs text-slate-600">{destination.label}</p>
                )}
              </div>
              {factors.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Scoring Factors
                  </h3>
                  <ul className="flex flex-col gap-3">
                    {factors.map((stat) => {
                      const value = Number(stat.value ?? 0);
                      return (
                        <li key={stat.label}>
                          <div className="flex items-start justify-between gap-2 text-xs">
                            <span className="min-w-0 break-words font-medium text-slate-700">{stat.label}</span>
                            {stat.ratingLabel && (
                              <span className="max-w-[45%] shrink-0 break-words text-right text-slate-600">
                                {stat.ratingLabel}
                              </span>
                            )}
                          </div>
                          <ScoreBar value={value} label={stat.label} className="mt-1.5 h-2.5" />
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  </section>
);

const FACTOR_SUMMARY_GRID = "[@container(min-width:36rem)]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto]";
const SECTION_DIVIDER_CLASS = "border-t border-slate-200 pt-5";

const FactorSummary = ({ factors }) => (
  <section className={`min-w-0 [container-type:inline-size] ${SECTION_DIVIDER_CLASS}`}>
    <h2 className="text-lg font-semibold text-black/80">Factor-Level Comparison</h2>
    <p className="mt-0.5 text-xs text-slate-600">
      The gap is the difference between the highest and lowest selected scores.
    </p>
    {factors.length === 0 ? (
      <p className="mt-3 text-sm text-slate-600">
        These destinations score identically on every factor.
      </p>
    ) : (
      <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 text-sm">
        <div aria-hidden="true" className={`hidden gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600 [@container(min-width:36rem)]:grid ${FACTOR_SUMMARY_GRID}`}>
          <span>Scoring factor</span>
          <span>Highest destination</span>
          <span>Lowest destination</span>
          <span className="min-w-16 text-right">Gap %</span>
        </div>
        <ul className="divide-y divide-slate-100">
          {factors.map((item) => (
            <li key={item.label} className={`grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 px-3 py-3 sm:px-4 ${FACTOR_SUMMARY_GRID}`}>
              <h3 className="col-span-full break-words font-medium text-slate-700 [@container(min-width:36rem)]:col-span-1">{item.label}</h3>
              <p className="col-start-1 row-start-2 break-words text-emerald-700 [@container(min-width:36rem)]:col-start-2 [@container(min-width:36rem)]:row-start-1">
                <span className="block text-xs text-slate-600 [@container(min-width:36rem)]:sr-only">Highest</span>
                {item.highest.name}
              </p>
              <p className="col-start-2 row-start-2 break-words text-rose-700 [@container(min-width:36rem)]:col-start-3 [@container(min-width:36rem)]:row-start-1">
                <span className="block text-xs text-slate-600 [@container(min-width:36rem)]:sr-only">Lowest</span>
                {item.lowest.name}
              </p>
              <p className="col-start-3 row-start-2 text-right tabular-nums text-slate-700 [@container(min-width:36rem)]:col-start-4 [@container(min-width:36rem)]:row-start-1 [@container(min-width:36rem)]:min-w-16">
                <span className="block text-xs text-slate-600 [@container(min-width:36rem)]:sr-only">Gap %</span>
                {item.gapPercent}%
              </p>
            </li>
          ))}
        </ul>
      </div>
    )}
  </section>
);

const AiDestinationComparisonResults = () => {
  const { state } = useLocation();
  const destinationIds = useMemo(
    () => (Array.isArray(state?.destinationIds) ? state.destinationIds : []),
    [state?.destinationIds],
  );
  const attributeLabel = state?.attribute || "";
  const apiAttribute = useMemo(() => toApiAttribute(attributeLabel), [attributeLabel]);
  const category = state?.category || "World Ranking";

  const [allDestinations, setAllDestinations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    if (destinationIds.length < MIN_COMPARISON_DESTINATIONS || !apiAttribute) return undefined;

    const controller = new AbortController();
    let isMounted = true;

    (async () => {
      setIsLoading(true);
      setHasError(false);
      try {
        const response = await axios.post(
          "/state-wise-weight-v2",
          {
            selectionType: category,
            continent: "World",
            attribute: apiAttribute,
            visaRequirement: "Show All",
            passportCountry: DEFAULT_PASSPORT_COUNTRY,
          },
          { signal: controller.signal },
        );
        if (!isMounted) return;
        setAllDestinations(response?.data?.data || []);
      } catch {
        if (isMounted) setHasError(true);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    })();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [apiAttribute, category, destinationIds.length]);

  // World rank = position in the full, already-sorted-by-score list.
  const rankedActive = useMemo(
    () => (allDestinations || []).filter((item) => item?.isActive === true),
    [allDestinations],
  );

  const selectedDestinations = useMemo(() => {
    return destinationIds
      .map((id) => {
        const worldRank = rankedActive.findIndex((item) => item._id === id) + 1;
        const destination = rankedActive.find((item) => item._id === id);
        if (!destination) return null;
        const scopeRank =
          rankedActive
            .filter((item) => item.continent === destination.continent)
            .findIndex((item) => item._id === id) + 1;
        return {
          ...destination,
          worldRank: worldRank || null,
          scopeRank: scopeRank || null,
          overallScore: Number(destination?.allScores?.[apiAttribute] ?? 0),
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.overallScore - a.overallScore);
  }, [destinationIds, rankedActive, apiAttribute]);

  const factorLabels = useMemo(() => {
    const labels = new Set();
    selectedDestinations.forEach((destination) => {
      (destination.quickStats || []).forEach((stat) => labels.add(stat.label));
      (destination.additionalFactors || []).forEach((stat) => labels.add(stat.label));
    });
    return Array.from(labels);
  }, [selectedDestinations]);

  const factorComparison = useMemo(() => {
    if (selectedDestinations.length < MIN_COMPARISON_DESTINATIONS) return [];
    return factorLabels
      .map((label) => {
        const values = selectedDestinations.map((destination) => ({
          name: getDestinationName(destination),
          value: getFactorValue(destination, label),
        }));
        const highest = values.reduce((a, b) => (b.value > a.value ? b : a));
        const lowest = values.reduce((a, b) => (b.value < a.value ? b : a));
        return {
          label,
          highest,
          lowest,
          gapPercent: Math.round((highest.value - lowest.value) * 10),
        };
      })
      .filter((item) => item.gapPercent > 0)
      .sort((a, b) => b.gapPercent - a.gapPercent);
  }, [factorLabels, selectedDestinations]);

  const narrative = useMemo(() => {
    if (selectedDestinations.length < MIN_COMPARISON_DESTINATIONS) return null;
    const [winner, runnerUp] = selectedDestinations;
    const winnerName = getDestinationName(winner);
    const runnerUpName = getDestinationName(runnerUp);
    const overallGapPercent = Math.round((winner.overallScore - runnerUp.overallScore) * 10);

    const factorGaps = factorLabels.map((label) => ({
      label,
      gapPercent: Math.round(
        (getFactorValue(winner, label) - getFactorValue(runnerUp, label)) * 10,
      ),
    }));
    const biggestEdge = factorGaps.reduce(
      (a, b) => (b.gapPercent > a.gapPercent ? b : a),
      factorGaps[0] || { label: "-", gapPercent: 0 },
    );
    const factorsWonCount = factorGaps.filter((item) => item.gapPercent > 0).length;
    const matchesOrExceedsAll =
      factorGaps.length > 0 && factorGaps.every((item) => item.gapPercent >= 0);

    return {
      bestMatch: `Best match: ${winnerName} for ${attributeLabel}. It ranks #${
        winner.worldRank || "-"
      } worldwide. It leads ${runnerUpName} by ${overallGapPercent}% in the overall score among the selected destinations.`,
      whyItLeads:
        factorGaps.length > 0
          ? `Why it leads: ${winnerName} has its largest positive weighted advantage over ${runnerUpName} in ${biggestEdge.label} (${biggestEdge.gapPercent}% higher). It scores higher on ${factorsWonCount} of ${factorGaps.length} factors compared with ${runnerUpName}.`
          : null,
      matchesOrExceeds: matchesOrExceedsAll
        ? `${winnerName} matches or exceeds ${runnerUpName} on every scoring factor.`
        : null,
    };
  }, [selectedDestinations, factorLabels, attributeLabel]);

  if (destinationIds.length < MIN_COMPARISON_DESTINATIONS) {
    return (
      <main className="pb-8">
        <p className="py-16 text-center text-black/70">
          Select at least {MIN_COMPARISON_DESTINATIONS} destinations to compare first.
        </p>
      </main>
    );
  }

  return (
    <main className="pb-8">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-play text-xl font-bold text-black/90 sm:text-2xl">
            Compare Destinations
          </h1>
          <span className="inline-flex items-center rounded-full border border-primary-blue/30 bg-primary-blue/5 px-4 py-1.5 text-xs font-semibold text-primary-blue">
            {attributeLabel}
          </span>
        </div>

        {isLoading ? (
          <div className="mt-10 flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-6 py-16 text-center text-sm text-slate-500">
            <FaSyncAlt className="animate-spin text-xl text-primary-blue" />
            <p>Loading comparison...</p>
          </div>
        ) : hasError || selectedDestinations.length < MIN_COMPARISON_DESTINATIONS ? (
          <div className="mt-10 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-6 py-16 text-center text-sm text-slate-500">
            Could not load this comparison. Please go back and try again.
          </div>
        ) : (
          <div className="mt-6 flex flex-col gap-8">
            <DestinationCards destinations={selectedDestinations} />
            <FactorSummary factors={factorComparison} />

            {/* 04 | Why this destination stands out */}
            {narrative && (
              <div className={SECTION_DIVIDER_CLASS}>
                <h2 className="text-lg font-semibold text-black/80">
                  Why This Destination Stands Out
                </h2>
                <div className="mt-2 flex flex-col gap-2 text-sm text-black/70">
                  <p>{narrative.bestMatch}</p>
                  {narrative.whyItLeads && <p>{narrative.whyItLeads}</p>}
                  {narrative.matchesOrExceeds && <p>{narrative.matchesOrExceeds}</p>}
                  <p className="text-xs text-slate-400">
                    Comparison is based on WoNo's selected attribute and normalized scoring inputs.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
};

export default AiDestinationComparisonResults;
