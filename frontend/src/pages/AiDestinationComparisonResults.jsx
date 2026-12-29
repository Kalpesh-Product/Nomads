import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { FaCheck, FaSyncAlt, FaTrophy } from "react-icons/fa";
import {
  BriefcaseBusiness, CalendarDays, Code2, Coins, Compass, CheckCircle2, FileCheck, Flower2,
  Handshake, HeartPulse, Laptop, Leaf, Lightbulb, Mountain, Plane,
  ReceiptText, Rocket, ShieldCheck, ShoppingCart, Sparkles, Star,
  TrendingUp, TriangleAlert, Users, Wallet, Wifi, Wind,
} from "lucide-react";
import { AI_SEARCH_FRAME_CLASS, AI_SEARCH_CONTENT_INSET_CLASS } from "../constants/aiSearchLayout";
import axios from "../utils/axios";
import { toApiAttribute } from "../utils/apiAttribute";
import { getAqiLevel, getBestRawMetrics, getRawMetric } from "../utils/rawMetrics";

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

const getScore = (value) =>
  value != null && value !== "" && Number.isFinite(Number(value)) ? Number(value) : null;

const fmtPercent = (scoreOutOf10) => {
  const score = getScore(scoreOutOf10);
  return score === null ? "—" : `${Number((score * 10).toFixed(1))}%`;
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
      style={{ width: value == null ? "0%" : fmtPercent(value), backgroundColor: getBarColor(value) }}
    />
  </div>
);

const DESTINATION_CARD_WIDTH_CLASSES = {
  3: "[@container(min-width:48rem)]:basis-[calc((100%-2rem)/3)]",
  4: "[@container(min-width:64rem)]:basis-[calc((100%-3rem)/4)]",
};

const FACTOR_ICONS = {
  costOfLiving: [Wallet, "text-emerald-600"],
  internet: [Wifi, "text-sky-600"],
  safety: [ShieldCheck, "text-green-600"],
  nomadCommunity: [Users, "text-violet-600"],
  workInfrastructure: [BriefcaseBusiness, "text-indigo-600"],
  airQualityIndex: [Wind, "text-emerald-600"],
  startupEcosystem: [Rocket, "text-orange-600"],
  healthcareCostIndex: [HeartPulse, "text-rose-600"],
  purchasingPower: [ShoppingCart, "text-emerald-600"],
  inflationStability: [TrendingUp, "text-teal-600"],
  meetupsEvents: [CalendarDays, "text-violet-600"],
  incubators: [Lightbulb, "text-amber-500"],
  climateEnvironment: [Leaf, "text-green-600"],
  lowerTaxes: [ReceiptText, "text-teal-600"],
  natureNomadTravelling: [Mountain, "text-green-700"],
  yoga: [Flower2, "text-fuchsia-600"],
  ventureCapitalPresence: [Handshake, "text-violet-600"],
  ventureCapitalInvestments: [Coins, "text-amber-600"],
  visaOpenness: [FileCheck, "text-teal-600"],
  healthcareQuality: [HeartPulse, "text-rose-600"],
  flightConnectivity: [Plane, "text-sky-600"],
  remoteJobs: [Laptop, "text-indigo-600"],
  techTalentDensity: [Code2, "text-indigo-600"],
  conferencesEvents: [CalendarDays, "text-violet-600"],
};

const getFactorIcon = (attribute) =>
  FACTOR_ICONS[attribute] || [Star, "text-amber-500"];

const getDestinationFactorBadge = (destinationId, factors) => {
  const strongest = factors
    .filter((factor) => factor.hasLead && factor.values.some(
      (value) => value.destinationId === destinationId && value.isLeader,
    ))
    .sort((a, b) => b.leadMargin - a.leadMargin)[0];

  if (!strongest) return null;
  const isJointLead = strongest.values.filter((value) => value.isLeader).length > 1;
  const [Icon, iconColor] = getFactorIcon(strongest.attribute);
  return {
    label: `${isJointLead ? "Joint best" : "Best"} for ${strongest.label}`,
    Icon,
    iconColor,
  };
};

const RAW_METRIC_ITEMS = [
  { key: "monthlyLivingCostUsd", label: "Cost / month", Icon: Wallet, color: "text-emerald-600", format: (value) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value) },
  { key: "broadbandDownloadMbps", label: "Mbps", Icon: Wifi, color: "text-sky-600", flag: "broadbandProvisional" },
  { key: "safetyIndex", label: "Safety Index", Icon: ShieldCheck, color: "text-green-600" },
  { key: "airQualityIndex", label: "AQI", Icon: Wind, color: "text-teal-600", flag: "airQualityModeled" },
];

const DestinationRawMetrics = ({ metrics, best }) => (
  <div className="mt-4 border-t border-slate-100 pt-3">
    <div role="list" aria-label="Destination measurements" className="-mx-2.5 grid grid-cols-[auto_auto_auto_auto] divide-x divide-slate-100 text-center">
      {RAW_METRIC_ITEMS.map((item) => {
        const { key, label, Icon, color, format, flag } = item;
        const value = getRawMetric(metrics, key);
        const hasValue = value !== null;
        const isFlagged = hasValue && flag && metrics?.[flag];
        const isBest = hasValue && value === best[key];
        const aqiLevel = key === "airQualityIndex" && hasValue ? getAqiLevel(value) : null;
        return (
          <div role="listitem" key={key} className="flex flex-col items-center gap-1 px-0.5">
            <Icon aria-hidden="true" className={`h-4 w-4 shrink-0 ${color}`} />
            <span className={`whitespace-nowrap rounded px-1 text-xs font-semibold tabular-nums ${isBest ? "bg-emerald-50 text-emerald-700" : "text-slate-800"}`}>
              {hasValue ? (format ? format(value) : value) : "N/A"}
              {aqiLevel && " AQI"}
              {isFlagged && <span className="text-amber-600">*</span>}
              {isBest && <span className="sr-only"> (best of selected)</span>}
            </span>
            {aqiLevel ? (
              <span className={`text-[10px] font-medium leading-tight ${aqiLevel.color}`}>{aqiLevel.label}</span>
            ) : (
              <span className="whitespace-nowrap text-[10px] leading-tight text-slate-600">{label}</span>
            )}
          </div>
        );
      })}
    </div>
    {/* <p className="mt-2 text-center text-[10px] leading-relaxed text-slate-500">
      {metrics?.researchOnly ? "Research preview" : !metrics ? "Measurements unavailable" : "Destination measurements"}
      {metrics?.broadbandProvisional || metrics?.airQualityModeled ? " · * Provisional or modeled" : ""}
      {metrics?.airQualityObservedAtLocal && ` · AQI: ${metrics.airQualityObservedAtLocal}`}
    </p> */}
  </div>
);

const hasRawMetrics = (destination) =>
  RAW_METRIC_ITEMS.some(({ key }) => destination.rawMetrics?.[key] != null);

const DestinationCards = ({ destinations, factors, overallMatchLabel }) => (
  <section aria-label="Destination scores" className="[container-type:inline-size]">
    <div className="flex flex-wrap items-stretch justify-center gap-4">
      {destinations.map((destination) => {
        const imageUrl = Array.isArray(destination.imageUrl)
          ? destination.imageUrl[0]
          : destination.imageUrl;
        const name = getDestinationName(destination);
        const isOverallBest = destination.overallScore === destinations[0].overallScore;
        const badge = isOverallBest
          ? { label: overallMatchLabel, Icon: FaTrophy, iconColor: "text-amber-500" }
          : getDestinationFactorBadge(destination._id, factors);
        const BadgeIcon = badge?.Icon;
        const rank = destinations.findIndex((item) => item.overallScore === destination.overallScore) + 1;

        return (
          <article
            key={destination._id}
            className={`flex min-w-0 basis-full flex-col overflow-hidden rounded-2xl border-2 bg-white [@container(min-width:32rem)]:basis-[calc((100%-1rem)/2)] ${DESTINATION_CARD_WIDTH_CLASSES[destinations.length] ?? ""} ${isOverallBest ? "border-primary-blue shadow-[0_3px_12px_rgba(0,174,239,0.14)]" : "border-slate-200/80 shadow-sm"}`}
          >
            <div className="relative h-36 shrink-0 bg-slate-100 sm:h-40 min-[2560px]:h-56">
              {imageUrl && <img src={imageUrl} alt="" className="h-full w-full object-cover" />}
              <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
                {badge && (
                  <span className={`inline-flex min-h-8 min-w-0 items-center gap-1.5 rounded-full border border-primary-blue/25 px-3 py-1.5 text-[11px] font-semibold leading-4 text-sky-800 shadow-sm ${isOverallBest ? "bg-sky-50" : "bg-white"}`}>
                    <BadgeIcon aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 ${badge.iconColor}`} />
                    {badge.label}
                  </span>
                )}
                <span aria-label={`Comparison rank ${rank}`} className="ml-auto inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full bg-primary-blue px-2.5 text-xs font-semibold leading-4 text-white shadow-sm">
                  #{rank}
                </span>
              </div>
            </div>
            <div className="flex flex-1 flex-col p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="break-words text-lg font-semibold leading-tight text-black/90">
                    {name}
                  </h2>
                  <p className="mt-1 break-words text-xs text-slate-600">
                    {destination.country || "—"}, {destination.continent || "—"}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xl font-bold leading-tight tabular-nums text-sky-700 sm:text-2xl">
                    {fmtPercent(destination.overallScore)}
                  </p>
                  <p className="mt-1 text-[11px] leading-4 text-slate-600">Overall match</p>
                </div>
              </div>
              <div className="mt-auto pt-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-slate-500">
                  <span>Worldwide {destination.worldRank ? `#${destination.worldRank}` : "—"}</span>
                  {destination.continent && destination.scopeRank && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{destination.continent} #{destination.scopeRank}</span>
                    </>
                  )}
                </div>
                <ScoreBar value={destination.overallScore} label="Overall score" className="mt-2.5 h-2.5" />
                {destination.label && (
                  <p className="mt-1 break-words text-xs font-medium text-slate-600">{destination.label}</p>
                )}
              </div>
              {destinations.some(hasRawMetrics) && (
                <DestinationRawMetrics metrics={destination.rawMetrics} best={getBestRawMetrics(destinations)} />
              )}
              {factors.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Scoring Factors
                  </h3>
                  <ul className="flex flex-col gap-2.5">
                    {factors.map((factor) => {
                      const stat = factor.values.find((value) => value.destinationId === destination._id);
                      return (
                        <li key={factor.label}>
                          <div className="flex items-start justify-between gap-2 text-xs">
                            <span className="min-w-0 break-words font-medium text-slate-700">{factor.label}</span>
                            <span className="shrink-0 font-semibold tabular-nums text-slate-800">{fmtPercent(stat?.value)}</span>
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <ScoreBar value={stat?.value} label={factor.label} className="h-2.5 min-w-0 flex-1" />
                            <span className="w-[78px] shrink-0 text-right text-[10px] leading-4 text-slate-600">
                              {stat?.ratingLabel || "—"}
                            </span>
                          </div>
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
    {factors.length > 0 && (
      <p className="mt-3 text-[0.5rem] leading-relaxed text-gray-500">
        <strong>Note:</strong> Your overall match combines several factors, each weighted for your chosen goal.
      </p>
    )}
  </section>
);

const FACTOR_COMPARISON_GRID = "grid-cols-[repeat(var(--comparison-count),minmax(0,1fr))] [@container(min-width:42rem)]:grid-cols-[minmax(7rem,1.15fr)_repeat(var(--comparison-count),minmax(0,1fr))_minmax(3.5rem,auto)]";
const SECTION_DIVIDER_CLASS = "border-t border-slate-200 pt-5";

const FactorSummary = ({ factors, destinations }) => (
  <section className={`min-w-0 [container-type:inline-size] ${SECTION_DIVIDER_CLASS}`}>
    <h2 className="text-lg font-semibold text-black/80">Factor-Level Comparison</h2>
    <p className="mt-1 text-xs leading-relaxed text-slate-600">
      Compare every selected destination. The highest scores are highlighted, and the gap shows the difference in percentage points.
    </p>
    {factors.length === 0 ? (
      <p className="mt-3 text-sm text-slate-600">Scoring factors are unavailable for this comparison.</p>
    ) : (
      <div
        role="table"
        aria-label="Factor-level comparison"
        style={{ "--comparison-count": destinations.length }}
        className="mt-3 overflow-hidden rounded-2xl border border-slate-200 text-sm"
      >
        <div role="row" className={`hidden gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700 [@container(min-width:42rem)]:grid ${FACTOR_COMPARISON_GRID}`}>
          <span role="columnheader">Scoring factor</span>
          {destinations.map((destination) => (
            <span role="columnheader" key={destination._id} className="min-w-0 break-words text-center">
              {getDestinationName(destination)}
            </span>
          ))}
          <span role="columnheader" className="text-right">Gap %</span>
        </div>
        <div role="rowgroup" className="divide-y divide-slate-100">
          {factors.map((factor) => (
            <div role="row" key={factor.label} className={`grid items-center gap-x-2 gap-y-2 px-3 py-3 sm:px-4 ${FACTOR_COMPARISON_GRID}`}>
              <div role="rowheader" className="col-span-full flex items-center justify-between gap-2 [@container(min-width:42rem)]:col-span-1">
                <h3 className="min-w-0 break-words text-xs font-semibold text-slate-700 sm:text-sm">{factor.label}</h3>
                <span className="shrink-0 text-xs text-slate-500 [@container(min-width:42rem)]:hidden">
                  Gap {factor.gapPercent == null ? "—" : `${factor.gapPercent}%`}
                </span>
              </div>
              {factor.values.map((stat) => (
                <div
                  role="cell"
                  key={stat.destinationId}
                  aria-label={`${stat.name}: ${fmtPercent(stat.value)}${stat.ratingLabel ? `, ${stat.ratingLabel}` : ""}${stat.isLeader && factor.hasLead ? ", highest score" : ""}`}
                  className={`min-w-0 rounded-lg px-1.5 py-2 text-center ${stat.isLeader && factor.hasLead ? "bg-emerald-50 text-emerald-800" : "bg-slate-50 text-slate-700"}`}
                >
                  <span className="mb-1 block break-words text-[11px] font-medium leading-tight [@container(min-width:42rem)]:hidden">
                    {stat.name}
                  </span>
                  <span className="inline-flex items-center justify-center gap-1 text-sm font-semibold leading-tight tabular-nums">
                    {fmtPercent(stat.value)}
                    {stat.isLeader && factor.hasLead && <FaCheck aria-hidden="true" className="shrink-0 text-[10px]" />}
                  </span>
                  <span className="mt-1 block break-words text-[10px] leading-tight sm:text-[11px]">
                    {stat.ratingLabel || "—"}
                  </span>
                </div>
              ))}
              <span role="cell" className="hidden text-right text-xs font-semibold tabular-nums text-slate-600 [@container(min-width:42rem)]:block">
                {factor.gapPercent == null ? "—" : `${factor.gapPercent}%`}
              </span>
            </div>
          ))}
        </div>
      </div>
    )}
  </section>
);

const formatPointGap = (difference) => {
  const points = Number((difference * 10).toFixed(1));
  return points === 0 && difference > 0 ? "less than 0.1" : String(points);
};

const formatList = (items) =>
  new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(items);

const FactorStrength = ({ entry }) => {
  if (entry.strengths.length) {
    return (
      <ul className="flex flex-wrap gap-1.5">
        {entry.strengths.map((factor) => {
          const [Icon, iconColor] = getFactorIcon(factor.attribute);
          return (
            <li key={factor.label} className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700">
              <Icon aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 ${iconColor}`} />
              <span className="min-w-0 break-words">
                {factor.leaders.length > 1 ? "Joint best" : "Best"} for {factor.label}
              </span>
              <strong className="shrink-0 tabular-nums text-sky-800">{fmtPercent(factor.value)}</strong>
            </li>
          );
        })}
      </ul>
    );
  }

  if (entry.closestFactor) {
    const factor = entry.closestFactor;
    return (
      <>
        Most competitive on <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{factor.label}</strong> ({fmtPercent(factor.value)}).
        {factor.deficit > 0 ? (
          <> It is {formatPointGap(factor.deficit)} percentage points behind {factor.leaders.join(" and ")}.</>
        ) : " It shares the highest score on this factor."}
      </>
    );
  }

  return "No comparable factor scores are available.";
};

const FactorTradeOff = ({ entry }) => {
  const factor = entry.tradeOff;
  if (!factor) {
    return entry.closestFactor
      ? "Matches or leads the other destinations on every comparable factor."
      : "A factor-level trade-off cannot be calculated.";
  }

  const leaderNames = formatList(factor.leaders);

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-slate-800">{factor.label}</p>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className="inline-flex flex-wrap items-baseline gap-1 rounded-md border border-slate-200 px-2 py-1">
          {entry.name} <strong className="tabular-nums text-sky-800">{fmtPercent(factor.value)}</strong>
        </span>
        <span className="text-slate-400">vs</span>
        <span className="inline-flex flex-wrap items-baseline gap-1 rounded-md border border-amber-200 bg-amber-50/60 px-2 py-1">
          {leaderNames} <strong className="tabular-nums text-amber-800">{fmtPercent(factor.highest)}</strong>
        </span>
      </div>
      <p className="text-xs leading-relaxed">
        Better {factor.leaders.length === 1 ? "choice" : "choices"} for {factor.label}: <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{leaderNames}</strong>
      </p>
    </div>
  );
};

const QuickDecisionGuide = ({ entries, isTie }) => (
  <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
    <h3 className="flex items-center gap-2 border-b border-slate-200 px-4 py-4 text-sm font-semibold text-slate-800 sm:px-5">
      <Compass aria-hidden="true" className="h-4 w-4 shrink-0 text-primary-blue" />
      Quick Decision Guide
    </h3>
    <ul className="flex flex-1 flex-col divide-y divide-slate-100">
      {entries.map((entry) => {
        const isOverallBest = entry.overallGap === 0;
        const guideStrengths = entry.strengths.slice(0, 2);
        const leadingFactor = guideStrengths[0];
        const strengthNames = formatList(guideStrengths.map((strength) => strength.label));
        const factor = leadingFactor || entry.closestFactor;
        const [Icon, iconColor] = isOverallBest
          ? [FaTrophy, "text-amber-500"]
          : getFactorIcon(factor?.attribute);
        const isJointLead = leadingFactor?.leaders.length > 1;
        const canChoose = isOverallBest || (leadingFactor && !isJointLead);
        const action = canChoose ? "Choose" : "Consider";

        return (
          <li key={entry.id} className="flex min-w-0 flex-1 items-center bg-white px-4 py-3 sm:px-5">
            <div className="flex items-start gap-2.5">
              <Icon aria-hidden="true" className={`mt-0.5 h-5 w-5 shrink-0 ${iconColor}`} />
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-slate-800">
                  {action} {entry.name}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {isOverallBest ? (
                    <>
                      {isTie ? "Joint best" : "Best"} overall match at <strong className="text-sky-800">{fmtPercent(entry.score)}</strong>.
                      {guideStrengths.length > 0 && (<> Top scores for <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{strengthNames}</strong>.</>)}
                    </>
                  ) : leadingFactor ? (
                    <>
                      {isJointLead ? "Top scores for " : "If you prioritise "}
                      <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{strengthNames}</strong>.
                    </>
                  ) : factor ? (
                    <>Most competitive on <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{factor.label}</strong> ({fmtPercent(factor.value)}).</>
                  ) : (
                    <>Overall match of <strong className="text-sky-800">{fmtPercent(entry.score)}</strong>.</>
                  )}
                </p>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  </div>
);

const ComparisonRecommendation = ({ recommendation, attributeLabel }) => {
  const { winner, overallLeaders, nextDestination, entries } = recommendation;
  const isTie = overallLeaders.length > 1;
  const winnerName = getDestinationName(winner);
  const leaderNames = overallLeaders.map(getDestinationName).join(" and ");
  const bestEntries = entries.filter((entry) => entry.overallGap === 0);

  return (
    <section className={`min-w-0 [container-type:inline-size] ${SECTION_DIVIDER_CLASS}`} aria-label="WONO AI Recommendation">
      <div className="flex items-center gap-2">
        <Sparkles aria-hidden="true" className="h-5 w-5 shrink-0 text-primary-blue" />
        <h2 className="text-lg font-semibold text-black/80">WONO AI Recommendation</h2>
      </div>
      <div className="mt-3 grid gap-4 [@container(min-width:48rem)]:grid-cols-2">
        <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-primary-blue/20 bg-white">
          <div className="flex items-start gap-3 bg-sky-50/60 px-4 py-4 sm:px-5">
            <FaTrophy aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
            <div className="min-w-0">
              <h3 className="font-semibold text-slate-800">
                {isTie ? `${leaderNames} share the best overall match` : `${winnerName} is the best overall match`}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">
                For <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{attributeLabel}</strong>,{" "}
                {isTie ? "they score" : "it scores"} <strong className="text-sky-700">{fmtPercent(winner.overallScore)}</strong>{" "}
                among the {entries.length} selected destinations.
                {nextDestination && (
                  <> {isTie ? "They lead" : `${winnerName} leads`} {getDestinationName(nextDestination)} by {formatPointGap(winner.overallScore - nextDestination.overallScore)} percentage points.</>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-1 flex-col divide-y divide-slate-100 border-t border-primary-blue/15">
            <div className="flex flex-1 flex-col justify-center px-4 py-4 sm:px-5">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-600" />
                {isTie ? "What makes these destinations great choices" : `What makes ${winnerName} a great choice`}
              </h4>
              <div className="mt-1.5 space-y-2 text-sm leading-relaxed text-slate-600">
                {bestEntries.map((entry) => (
                  <p key={entry.id}>
                    <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{entry.name}</strong>{" "}
                    {entry.strengths.length ? (
                      <>has some of the best scores for <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{formatList(entry.strengths.slice(0, 3).map((factor) => factor.label))}</strong> among your selected destinations.</>
                    ) : entry.closestFactor ? (
                      <>is most competitive on <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{entry.closestFactor.label}</strong>.</>
                    ) : (
                      <>has a top overall match. Individual factor scores are unavailable for comparison.</>
                    )}
                  </p>
                ))}
              </div>
            </div>
            <div className="flex flex-1 flex-col justify-center px-4 py-4 sm:px-5">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <TriangleAlert aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-500" />
                What to consider before choosing
              </h4>
              <div className="mt-1.5 space-y-2 text-sm leading-relaxed text-slate-600">
                {bestEntries.map((entry) => (
                  <p key={entry.id}>
                    {entry.tradeOffs.length ? (
                      entry.tradeOffs.slice(0, isTie ? 1 : 2).map((factor, index) => (
                        <span key={factor.label}>
                          {index > 0 && " "}
                          <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{formatList(factor.leaders)}</strong>{" "}
                          {factor.leaders.length === 1 ? "scores" : "score"} higher than {entry.name} for{" "}
                          <strong className={NARRATIVE_HIGHLIGHT_CLASS}>{factor.label}</strong>.
                        </span>
                      ))
                    ) : entry.closestFactor ? (
                      <><strong className={NARRATIVE_HIGHLIGHT_CLASS}>{entry.name}</strong> matches or leads the other destinations on every comparable factor.</>
                    ) : (
                      <>More factor data is needed to compare {entry.name} with the alternatives.</>
                    )}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </div>

        <QuickDecisionGuide entries={entries} isTie={isTie} />
      </div>
      <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <h3 className="border-b border-slate-200 px-4 py-4 text-sm font-semibold text-slate-800 sm:px-5">Destination strengths and trade-offs</h3>
        <div className="divide-y divide-slate-100">
          {entries.map((entry) => (
            <article key={entry.id} className="grid gap-3 px-4 py-4 sm:px-5 [@container(min-width:48rem)]:grid-cols-[minmax(8rem,.7fr)_minmax(0,1.2fr)_minmax(0,1.2fr)] [@container(min-width:48rem)]:gap-6">
              <div>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <h3 className="text-sm font-semibold text-black/90">{entry.name}</h3>
                  <span className="text-sm font-semibold tabular-nums text-sky-700">{fmtPercent(entry.score)}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {entry.overallGap === 0
                    ? (isTie ? "Joint best overall match" : "Best overall match")
                    : `${formatPointGap(entry.overallGap)} percentage points behind the best match`}
                </p>
              </div>
              <div className="min-w-0 text-sm leading-relaxed text-slate-600">
                <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-sky-800">
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-600" />
                  Why consider it
                </h4>
                <FactorStrength entry={entry} />
              </div>
              <div className="min-w-0 text-sm leading-relaxed text-slate-600">
                <h4 className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-sky-800">
                  <TriangleAlert aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-500" />
                  Key trade-off
                </h4>
                <FactorTradeOff entry={entry} />
              </div>
            </article>
          ))}
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-600">
        Overall rankings use WONO’s scoring weights for your selected attribute. Recommendations reflect the scores of the destinations in this comparison.
      </p>
    </section>
  );
};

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

    return factorLabels.map((label) => {
      const values = selectedDestinations.map((destination) => {
        const factor = getFactor(destination, label);
        return {
          destinationId: destination._id,
          name: getDestinationName(destination),
          value: getScore(factor?.value),
          ratingLabel: factor?.ratingLabel,
          attribute: factor?.attribute,
          scoringWeight: getScore(factor?.scoringWeight),
        };
      });

      const scores = values
        .map((item) => item.value)
        .filter((value) => value !== null)
        .sort((a, b) => b - a);
      const highest = scores[0];
      const lowest = scores.at(-1);
      const hasLead = scores.length > 1 && highest > lowest;
      const nextLower = scores.find((score) => score < highest);

      return {
        label: label === "Internet Speed" ? "Internet Quality" : label,
        attribute: values.find((item) => item.attribute)?.attribute,
        scoringWeight: values.find((item) => item.scoringWeight !== null)?.scoringWeight,
        values: values.map((item) => ({
          ...item,
          isLeader: item.value !== null && item.value === highest,
        })),
        hasLead,
        leadMargin: hasLead ? highest - nextLower : 0,
        gapPercent: scores.length > 1 ? Number(((highest - lowest) * 10).toFixed(1)) : null,
      };
    });
  }, [factorLabels, selectedDestinations]);

  const recommendation = useMemo(() => {
    if (selectedDestinations.length < MIN_COMPARISON_DESTINATIONS) return null;

    const winner = selectedDestinations[0];
    const overallLeaders = selectedDestinations.filter(
      (destination) => destination.overallScore === winner.overallScore,
    );
    const nextDestination = selectedDestinations.find(
      (destination) => destination.overallScore < winner.overallScore,
    );

    const entries = selectedDestinations.map((destination) => {
      const comparisons = factorComparison.flatMap((factor) => {
        const current = factor.values.find((value) => value.destinationId === destination._id);
        const available = factor.values.filter((value) => value.value !== null);
        if (current?.value == null || available.length < 2) return [];

        const highest = Math.max(...available.map((value) => value.value));
        return [{
          label: factor.label,
          attribute: factor.attribute,
          value: current.value,
          highest,
          leaders: available.filter((value) => value.value === highest).map((value) => value.name),
          deficit: highest - current.value,
          hasLead: factor.hasLead,
          leadMargin: factor.leadMargin,
        }];
      });

      const strengths = comparisons
        .filter((factor) => factor.hasLead && factor.deficit === 0)
        .sort((a, b) => b.leadMargin - a.leadMargin);
      const closestFactor = [...comparisons].sort(
        (a, b) => a.deficit - b.deficit || b.value - a.value,
      )[0];
      const tradeOffs = comparisons
        .filter((factor) => factor.deficit > 0)
        .sort((a, b) => b.deficit - a.deficit);

      return {
        id: destination._id,
        name: getDestinationName(destination),
        score: destination.overallScore,
        overallGap: winner.overallScore - destination.overallScore,
        strengths,
        closestFactor,
        tradeOff: tradeOffs[0],
        tradeOffs,
      };
    });

    return { winner, overallLeaders, nextDestination, entries };
  }, [selectedDestinations, factorComparison]);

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
            <DestinationCards
              destinations={selectedDestinations}
              factors={factorComparison}
              overallMatchLabel={recommendation?.overallLeaders.length > 1 ? "Joint best match" : "Best overall match"}
            />
            {recommendation && (
              <ComparisonRecommendation recommendation={recommendation} attributeLabel={attributeLabel} />
            )}

            <FactorSummary factors={factorComparison} destinations={selectedDestinations} />
          </div>
        )}
      </div>
    </main>
  );
};

export default AiDestinationComparisonResults;
