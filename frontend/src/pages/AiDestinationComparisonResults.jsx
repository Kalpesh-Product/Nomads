import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { FaSyncAlt } from "react-icons/fa";
import { AI_SEARCH_FRAME_CLASS, AI_SEARCH_CONTENT_INSET_CLASS } from "../constants/aiSearchLayout";
import axios from "../utils/axios";
import { toApiAttribute } from "../utils/apiAttribute";

const DEFAULT_PASSPORT_COUNTRY = "India";
const MIN_COMPARISON_DESTINATIONS = 2;
const NARRATIVE_HIGHLIGHT_CLASS = "font-semibold text-black/90";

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

const getFactor = (destination, label) =>
  (destination.quickStats || []).find((item) => item.label === label) ||
  (destination.additionalFactors || []).find((item) => item.label === label);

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

const DestinationCards = ({ destinations, overallMatchLabel }) => (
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
            <div className="relative h-40 shrink-0 bg-slate-100 min-[2560px]:h-56">
              {imageUrl && <img src={imageUrl} alt="" className="h-full w-full object-cover" />}
              {destination.overallScore === destinations[0].overallScore && (
                <span className="absolute left-3 top-3 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 shadow-sm">
                  {overallMatchLabel}
                </span>
              )}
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
                  <span>Worldwide {destination.worldRank ? `#${destination.worldRank}` : "-"}</span>
                  {destination.continent && destination.scopeRank && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{destination.continent} #{destination.scopeRank}</span>
                    </>
                  )}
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
                {item.highest.ratingLabel && <span className="mt-0.5 block text-xs text-slate-600">{item.highest.ratingLabel}</span>}
              </p>
              <p className="col-start-2 row-start-2 break-words text-rose-700 [@container(min-width:36rem)]:col-start-3 [@container(min-width:36rem)]:row-start-1">
                <span className="block text-xs text-slate-600 [@container(min-width:36rem)]:sr-only">Lowest</span>
                {item.lowest.name}
                {item.lowest.ratingLabel && <span className="mt-0.5 block text-xs text-slate-600">{item.lowest.ratingLabel}</span>}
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
        const values = selectedDestinations.map((destination) => {
          const factor = getFactor(destination, label);
          return {
            name: getDestinationName(destination),
            value: Number(factor?.value ?? 0),
            ratingLabel: factor?.ratingLabel,
          };
        });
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
    const winnerName = <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{getDestinationName(winner)}</strong>;
    const runnerUpName = <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{getDestinationName(runnerUp)}</strong>;
    const isOverallTie = winner.overallScore === runnerUp.overallScore;
    const overallGapPercent = Number(((winner.overallScore - runnerUp.overallScore) * 10).toFixed(1));

    const factorGaps = factorLabels.map((label) => {
      const winnerFactor = getFactor(winner, label);
      const runnerUpFactor = getFactor(runnerUp, label);
      const rawGap = (Number(winnerFactor?.value ?? 0) - Number(runnerUpFactor?.value ?? 0)) * 10;
      const weight = winnerFactor?.scoringWeight ?? runnerUpFactor?.scoringWeight ?? 1;
      return { label, rawGap, weightedGap: rawGap * weight };
    });
    const biggestEdge = factorGaps.reduce(
      (largest, factor) => (factor.rawGap > largest.rawGap ? factor : largest),
      { rawGap: 0 },
    );
    const biggestTradeOff = factorGaps.reduce(
      (lowest, factor) => (factor.weightedGap < lowest.weightedGap ? factor : lowest),
      { weightedGap: 0 },
    );

    const factorOutcome = biggestTradeOff.weightedGap < 0 ? (
        <>
          {runnerUpName} scores {Number((-biggestTradeOff.rawGap).toFixed(1))} percentage points higher on{" "}
          <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{biggestTradeOff.label}</strong>.
        </>
      ) : <>{winnerName} matches or exceeds {runnerUpName} on every scoring factor.</>;

    return {
      isOverallTie,
      heading: isOverallTie
        ? "Why these destinations stand out"
        : `Why ${getDestinationName(winner)} Destination Stands Out`,
      hasFactors: factorGaps.length > 0,
      leaderHeading: `Where ${getDestinationName(winner)} leads`,
      runnerUpHeading: biggestTradeOff.weightedGap < 0
        ? `Where ${getDestinationName(runnerUp)} leads`
        : "Factor trade-off",
      bestMatch: isOverallTie ? (
        <>
          <strong className={NARRATIVE_HIGHLIGHT_CLASS}>
            {selectedDestinations.filter((destination) => destination.overallScore === winner.overallScore).map(getDestinationName).join(", ")}
          </strong> share the highest overall score for <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{attributeLabel}</strong>.
        </>
      ) : (
        <>
          {winnerName} leads {runnerUpName} by {overallGapPercent} percentage points for{" "}
          <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{attributeLabel}</strong>.
        </>
      ),
      whyItLeads: biggestEdge.rawGap > 0 ? (
        <>
          On <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{biggestEdge.label}</strong>, it scores{" "}
          {Number(biggestEdge.rawGap.toFixed(1))} percentage points higher than {runnerUpName}.
        </>
      ) : <>{runnerUpName} matches or exceeds {winnerName} on every scoring factor.</>,
      factorOutcome,
    };
  }, [selectedDestinations, factorLabels, attributeLabel]);

  if (destinationIds.length < MIN_COMPARISON_DESTINATIONS) {
    return (
      <main className={`pb-8 ${AI_SEARCH_FRAME_CLASS}`}>
        <p className="py-16 text-center text-black/70">
          Select at least {MIN_COMPARISON_DESTINATIONS} destinations to compare first.
        </p>
      </main>
    );
  }

  return (
    <main className={`pb-8 ${AI_SEARCH_FRAME_CLASS}`}>
      <div className={AI_SEARCH_CONTENT_INSET_CLASS}>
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
            <DestinationCards destinations={selectedDestinations} overallMatchLabel={narrative?.isOverallTie ? "Joint best match" : "Best overall match"} />
            <FactorSummary factors={factorComparison} />

            {/* 04 | Why this destination stands out */}
            {narrative && (
              <div className={SECTION_DIVIDER_CLASS}>
                <h2 className="text-lg font-semibold text-black/80">
                  {narrative.heading}
                </h2>
                <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed text-black/70 marker:text-slate-400">
                  <li>
                    <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{narrative.isOverallTie ? "Joint best match" : "Best overall match"}</strong>
                    {" — "}{narrative.bestMatch}
                  </li>
                  {narrative.hasFactors && (
                    <>
                      <li>
                        <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{narrative.leaderHeading}</strong>
                        {" — "}{narrative.whyItLeads}
                      </li>
                      <li>
                        <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{narrative.runnerUpHeading}</strong>
                        {" — "}{narrative.factorOutcome}
                      </li>
                    </>
                  )}
                </ul>
                <p className="mt-3 text-xs text-slate-600">
                  Overall rankings use the scoring weights for your selected attribute.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
};

export default AiDestinationComparisonResults;
