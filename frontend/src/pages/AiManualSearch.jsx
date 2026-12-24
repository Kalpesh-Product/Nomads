import { useQuery } from "@tanstack/react-query";
import React, {
  useCallback,
  useMemo,
  useRef,
  useState,
  useEffect,
} from "react";
import "driver.js/dist/driver.css";
import { Helmet } from "@dr.pogodin/react-helmet";
import {
  HiOutlineChevronDown,
  HiOutlineQuestionMarkCircle,
  HiOutlineSearch,
  HiOutlineX,
} from "react-icons/hi";
import { FaCheck } from "react-icons/fa";
import { useDispatch } from "react-redux";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { setFormValues } from "../features/locationSlice";
import useAuth from "../hooks/useAuth";
import useSpecialUserEmails from "../hooks/useSpecialUserEmails";
import axios from "../utils/axios";
import { createDriverGuide } from "../utils/driverGuide";

import { aiDestinationCards } from "../constants/aiDestinationCards";
import { persistSelectedDestination } from "../utils/selectedDestinationSession";
import { companyLocationsQueryOptions } from "../utils/classicSearchLocations";
import { createClassicSearchOrigin } from "../utils/aiSearchOriginNavigation.js";

const searchBarBadgeClassName =
  "inline-flex min-h-[40px] min-w-[5rem] items-center rounded-full border border-black/30 px-4 py-2 text-xs font-medium text-black/85";
const contentAlignClassName = "max-[820px]:!px-0 md:px-10 lg:px-0";

// const countOptions = [
//   { label: "1 - 5", value: "1-5" },
//   { label: "5 - 10", value: "5-10" },
//   { label: "10 - 25", value: "10-25" },
//   { label: "25+", value: "25+" },
// ];

const TYPING_INTERVAL_MS = 7;
const MANUAL_SEARCH_GUIDE_SEEN_KEY = "wono-manual-search-guide-seen";
const ARE_GUIDES_TEMPORARILY_DISABLED = false;

const normalizeLocationKey = (value = "") =>
  value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");

const getLocationKey = (country, state) =>
  `${normalizeLocationKey(country)}|${normalizeLocationKey(state)}`;

const destinationCardTitleLookup = aiDestinationCards.reduce(
  (lookup, destination) => {
    const country = destination.routeCountry || destination.country;
    const title =
      destination.title || destination.displayCity || destination.city;
    const locationKeys = [
      destination.routeCity,
      destination.city,
      destination.displayCity,
    ].filter(Boolean);

    locationKeys.forEach((locationName) => {
      lookup.set(getLocationKey(country, locationName), title);
    });

    return lookup;
  },
  new Map(),
);

const DropdownBadge = ({
  label,
  options,
  selectedValue,
  isOpen,
  onToggle,
  onSelect,
  disabled = false,
  tourId,
}) => {
  return (
    <div className="relative w-full min-w-0 flex-1" data-tour={tourId}>
      <button
        type="button"
        onClick={onToggle}
        disabled={disabled}
        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors sm:px-5 ${
          disabled
            ? "cursor-not-allowed border-black/10 bg-black/[0.03] text-black/35"
            : isOpen
              ? "border-sky-500 bg-sky-500 text-white"
              : "border-black/20 bg-white text-black/85 hover:border-sky-500"
        }`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="truncate">{selectedValue}</span>
        <HiOutlineChevronDown
          size={18}
          className={`shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && !disabled && (
        <div className="absolute top-full z-40 mt-3 w-full min-w-[11rem] max-w-[calc(100vw-4rem)] rounded-2xl border border-sky-100 bg-white p-2 shadow-[0_12px_30px_rgba(15,23,42,0.12)]">
          <ul
            className="max-h-72 overflow-y-auto"
            role="listbox"
            aria-label={label}
          >
            {options.map((option) => {
              const isSelected =
                option.value === selectedValue ||
                option.label === selectedValue;

              return (
                <li key={option.value}>
                  <button
                    type="button"
                    onClick={() => onSelect(option.value)}
                    className={`group flex w-full items-center rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                      isSelected
                        ? "bg-sky-50 font-medium text-sky-600"
                        : "text-black/80 hover:bg-slate-50"
                    }`}
                    role="option"
                    aria-selected={isSelected}
                  >
                    <span className="mr-2 inline-flex w-4 shrink-0 items-center justify-center">
                      <FaCheck
                        size={13}
                        className={`shrink-0 text-primary-blue transition-opacity ${
                          isSelected
                            ? "opacity-100"
                            : "opacity-0 group-hover:opacity-100"
                        }`}
                        aria-hidden="true"
                      />
                    </span>
                    <span>{option.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};

const AiManualSearch = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { continent: continentParam, country: countryParam } = useParams();
  const dispatch = useDispatch();
  const dropdownContainerRef = useRef(null);
  const hasAutoStartedManualSearchGuideRef = useRef(false);
  const { auth } = useAuth();

  const [openDropdown, setOpenDropdown] = useState(null);
  const [selectedContinent, setSelectedContinent] = useState(() =>
    continentParam ? decodeURIComponent(continentParam) : "",
  );
  const [selectedCountry, setSelectedCountry] = useState(() =>
    countryParam ? decodeURIComponent(countryParam) : "",
  );
  const [selectedLocation, setSelectedLocation] = useState("");
  const [typedTopHeading, setTypedTopHeading] = useState("");

  const user = auth?.user || {};

  // Special users who can see all locations, managed dynamically via the
  // Wono Master Panel's User Access module.
  const specialUserEmails = useSpecialUserEmails();

  const { data: rawLocations = [] } = useQuery(companyLocationsQueryOptions);
  const locations = useMemo(() => {
    const userEmail = user?.email?.toLowerCase();
    const isSpecialUser = specialUserEmails.includes(userEmail);

    if (isSpecialUser) return rawLocations;

    return rawLocations
      .map((country) => ({
        ...country,
        states: (country.states || []).filter((state) => state?.isPublic),
      }))
      .filter((country) => (country.states?.length || 0) > 0);
  }, [rawLocations, user?.email, specialUserEmails]);

  const { data: destinationTitleLookup = new Map() } = useQuery({
    queryKey: ["state-wise-destination-titles"],
    queryFn: async () => {
      try {
        const response = await axios.get("state-wise-weight");
        const destinations = response?.data?.data || [];

        const lookup = new Map();

        destinations.forEach((destination) => {
          if (!destination?.title || !destination?.country) return;

          [destination.state, destination.title]
            .filter(Boolean)
            .forEach((locationName) => {
              lookup.set(
                getLocationKey(destination.country, locationName),
                destination.title,
              );
            });
        });

        return lookup;
      } catch (error) {
        console.error(error?.response?.data?.message);
        return new Map();
      }
    },
    enabled: Boolean(selectedCountry),
    staleTime: 30 * 60 * 1000,
    gcTime: 2 * 60 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const continentOptions = useMemo(() => {
    const uniqueContinents = [
      ...new Set(locations.map((item) => item.continent).filter(Boolean)),
    ];

    return uniqueContinents
      .map((continent) => ({
        label: continent.charAt(0).toUpperCase() + continent.slice(1),
        value: continent.toLowerCase(),
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [locations]);

  const countryOptions = useMemo(() => {
    const filtered = selectedContinent
      ? locations.filter(
          (item) =>
            item.continent?.toLowerCase() === selectedContinent?.toLowerCase(),
        )
      : locations;

    return filtered
      .map((item) => ({
        label: item.country
          ? item.country.charAt(0).toUpperCase() + item.country.slice(1)
          : "",
        value: item.country?.toLowerCase(),
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [locations, selectedContinent]);

  const locationOptions = useMemo(() => {
    const countryData = locations.find(
      (item) => item.country?.toLowerCase() === selectedCountry?.toLowerCase(),
    );

    return (
      countryData?.states?.map((item) => ({
        label:
          destinationTitleLookup.get(
            getLocationKey(countryData.country, item.name),
          ) ||
          destinationCardTitleLookup.get(
            getLocationKey(countryData.country, item.name),
          ) ||
          item.title ||
          item.name,
        value: item.name?.toLowerCase(),
      })) || []
    );
  }, [destinationTitleLookup, locations, selectedCountry]);

  const continentLabel =
    continentOptions.find((option) => option.value === selectedContinent)
      ?.label || "Continent";
  const countryLabel =
    countryOptions.find((option) => option.value === selectedCountry)?.label ||
    "Country";
  const locationLabel =
    locationOptions.find((option) => option.value === selectedLocation)
      ?.label || "Location";
  const topTypingIntervalRef = useRef(null);

  const hasAllSelections = Boolean(
    selectedContinent && selectedCountry && selectedLocation,
  );
  const initialTopHeadingText =
    "Please select one option from each below so that I can display the best curated results.";
  const selectedTopHeadingText =
    "Curating the best results for you. Click on Search to continue.";
  const searchBarBadges = [
    "Classic Search",
    selectedContinent && continentLabel,
    selectedCountry && countryLabel,
    selectedLocation && locationLabel,
  ].filter(Boolean);

  const handleDropdownToggle = (dropdownKey) => {
    setOpenDropdown((current) =>
      current === dropdownKey ? null : dropdownKey,
    );
  };

  const navigateToManualSearchStep = ({ continent = "", country = "" }) => {
    const encodedContinent = continent
      ? `/${encodeURIComponent(continent)}`
      : "";
    const encodedCountry = country ? `/${encodeURIComponent(country)}` : "";

    navigate({
      pathname: `/manual-search${encodedContinent}${encodedCountry}`,
      search: location.search,
    });
  };

  const navigateToSearchResults = ({
    continent,
    country,
    selectedLocation,
  }) => {
    const formValues = {
      continent,
      country,
      location: selectedLocation,
      category: "",
      count: "",
    };

    dispatch(setFormValues(formValues));

    const selectedLocationTitle =
      locationOptions.find((option) => option.value === selectedLocation)
        ?.label || selectedLocation;
    const badges = [
      "Classic Search",
      continentOptions.find((option) => option.value === continent)?.label,
      countryOptions.find((option) => option.value === country)?.label,
      selectedLocationTitle,
    ].filter(Boolean);

    persistSelectedDestination({
      continent,
      country,
      city: selectedLocation,
      title: selectedLocationTitle,
    });

    navigate(
      `/verticals?country=${encodeURIComponent(country)}&location=${encodeURIComponent(selectedLocation)}`,
      {
        state: {
          searchContext: "classic",
          searchOrigin: createClassicSearchOrigin({
            location,
            continent,
            country,
            selectedLocation,
          }),
          selectedStateLabel: selectedLocationTitle,
          breadcrumbFilters: {
            continent,
            country,
            location: selectedLocation,
          },
          searchBarBadges: badges,
        },
      },
    );
  };

  const handleSearch = () => {
    if (!hasAllSelections) return;

    navigateToSearchResults({
      continent: selectedContinent,
      country: selectedCountry,
      selectedLocation,
    });
  };

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        dropdownContainerRef.current &&
        !dropdownContainerRef.current.contains(event.target)
      ) {
        setOpenDropdown(null);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    setSelectedContinent(
      continentParam ? decodeURIComponent(continentParam) : "",
    );
    setSelectedCountry(countryParam ? decodeURIComponent(countryParam) : "");
    setSelectedLocation("");
    setOpenDropdown(null);
  }, [continentParam, countryParam]);

  useEffect(() => {
    const clearTypingAnimations = () => {
      if (topTypingIntervalRef.current) {
        clearInterval(topTypingIntervalRef.current);
        topTypingIntervalRef.current = null;
      }
    };

    const animateTypedText = (text, setText, onComplete) => {
      setText("");

      if (!text) {
        onComplete?.();
        return null;
      }

      let currentIndex = 0;

      const intervalId = setInterval(() => {
        currentIndex += 1;
        setText(text.slice(0, currentIndex));

        if (currentIndex >= text.length) {
          clearInterval(intervalId);
          onComplete?.();
        }
      }, TYPING_INTERVAL_MS);

      return intervalId;
    };

    clearTypingAnimations();

    if (hasAllSelections) {
      topTypingIntervalRef.current = animateTypedText(
        selectedTopHeadingText,
        setTypedTopHeading,
      );
    } else {
      topTypingIntervalRef.current = animateTypedText(
        initialTopHeadingText,
        setTypedTopHeading,
      );
    }

    return () => {
      clearTypingAnimations();
    };
  }, [hasAllSelections, initialTopHeadingText, selectedTopHeadingText]);

  const startManualSearchGuide = useCallback(() => {
    if (typeof window === "undefined" || ARE_GUIDES_TEMPORARILY_DISABLED) {
      return;
    }

    const getVisibleElement = (selector) =>
      Array.from(document.querySelectorAll(selector)).find(
        (element) =>
          element.getClientRects().length > 0 &&
          window.getComputedStyle(element).visibility !== "hidden",
      );

    const guideSteps = [
      {
        selector: '[data-tour="manual-search-continent-filter"]',
        popover: {
          title: "Choose a continent",
          description:
            "Start by narrowing the search to the region you want to explore.",
          side: "bottom",
          align: "start",
        },
      },
      {
        selector: '[data-tour="manual-search-country-filter"]',
        popover: {
          title: "Choose a country",
          description:
            "After selecting a continent, pick the country for your classic search.",
          side: "bottom",
          align: "start",
        },
      },
      {
        selector: '[data-tour="manual-search-location-filter"]',
        popover: {
          title: "Choose a location",
          description:
            "Finish with a city or state to open curated listings for that place.",
          side: "bottom",
          align: "start",
        },
      },
    ]
      .map(({ selector, popover }) => ({
        element: getVisibleElement(selector),
        popover,
      }))
      .filter((step) => step.element);

    if (!guideSteps.length) {
      return;
    }

    const guide = createDriverGuide({
      showProgress: true,
      allowClose: true,
      animate: true,
      overlayOpacity: 0.55,
      popoverClass: "wono-driver-popover",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      steps: guideSteps,
      guideSeenKey: MANUAL_SEARCH_GUIDE_SEEN_KEY,
    });

    guide?.drive();
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      ARE_GUIDES_TEMPORARILY_DISABLED ||
      hasAutoStartedManualSearchGuideRef.current ||
      window.localStorage.getItem(MANUAL_SEARCH_GUIDE_SEEN_KEY) === "1"
    ) {
      return undefined;
    }

    hasAutoStartedManualSearchGuideRef.current = true;

    const guideDelay = window.setTimeout(() => {
      startManualSearchGuide();
    }, 700);

    return () => {
      window.clearTimeout(guideDelay);
    };
  }, [startManualSearchGuide]);

  return (
    <div className="min-h-full bg-white">
      <Helmet>
        <title>
          WONO Manual Search | Find Digital Nomad Places, Coworking, Workation
          &amp; Stay
        </title>
        <meta
          name="description"
          content="Search WONO manually to find places for digital nomads, including coworking, coliving, communities and other resources for working and living anywhere."
        />
        <meta
          name="keywords"
          content="WONO manual search, WONO search, digital nomad search, digital nomad places, digital nomad platform, digital nomad destinations, digital nomad community, coworking spaces, coliving spaces, digital nomad accommodation, remote work spaces, work from anywhere, remote work, workation destinations, nomad places, nomad resources, places to work, places to stay, search digital nomad locations, find coworking spaces, find coliving spaces, find remote work locations, location independent lifestyle, Nomad Cafes, Workfriendly cafes"
        />
        <meta
          property="og:title"
          content="WONO Manual Search | Find Digital Nomad Places, Coworking, Workation & Stay"
        />
        <meta
          property="og:description"
          content="Search WONO manually to find places for digital nomads, including coworking, coliving, communities and other resources for working and living anywhere."
        />
        <meta property="og:type" content="website" />
        <link rel="canonical" href="https://wono.co/manual-search" />
      </Helmet>
      <main className="pb-8">
        <div className="mx-0 w-full max-w-none px-3 sm:max-w-[20rem] sm:px-6 max-[820px]:!max-w-none max-[820px]:!px-3 lg:mx-auto lg:max-w-none lg:px-0 lg:min-w-[75%]">
          <div className="rounded-[10px] bg-white px-0 pb-6">
            <div
              className={`mt-6 mb-6 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between ${contentAlignClassName}`}
            >
              <p className="text-sm font-medium leading-snug text-black/85 lg:text-[0.9rem] font-play">
                {typedTopHeading}
              </p>
              {/* Guide button hidden for now. Uncomment when guides should be manually accessible again.
              <button
                type="button"
                onClick={startManualSearchGuide}
                className="inline-flex w-fit items-center gap-1.5 rounded-full border border-black/15 bg-white px-3 py-1.5 text-xs font-medium text-black/75 shadow-sm transition-colors hover:border-sky-500 hover:text-sky-600"
              >
                <HiOutlineQuestionMarkCircle
                  className="text-base"
                  aria-hidden="true"
                />
                Guide
              </button>
              */}
            </div>

            <div className={contentAlignClassName}>
              <div className="mt-4 hidden max-w-full items-center rounded-[30px] border bg-white px-4 py-2 shadow-[0_5px_14px_rgba(0,0,0,0.12)] sm:flex max-[820px]:!hidden">
                <div className="flex flex-wrap items-center gap-2">
                  {searchBarBadges.map((badgeLabel, index) => (
                    <div
                      key={`${badgeLabel}-${index}`}
                      className={searchBarBadgeClassName}
                    >
                      <span className="truncate">{badgeLabel}</span>
                    </div>
                  ))}
                </div>
                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate("/")}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 text-black/70 transition-colors hover:bg-black/5 hover:text-black"
                    aria-label="Clear search and go back"
                  >
                    <HiOutlineX size={24} />
                  </button>
                  <button
                    type="button"
                    onClick={handleSearch}
                    className={`inline-flex items-center justify-center rounded-full transition-colors ${
                      hasAllSelections
                        ? "text-black/90 hover:text-sky-600"
                        : "cursor-not-allowed text-black/90"
                    }`}
                    aria-label="Search listings"
                    disabled={!hasAllSelections}
                  >
                    <HiOutlineSearch size={34} />
                  </button>
                </div>
              </div>
            </div>

            <div
              className={`relative mt-6 ${contentAlignClassName}`}
              ref={dropdownContainerRef}
            >
              <div className="relative z-30 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 sm:items-stretch max-[820px]:!grid-cols-1 lg:grid-cols-3">
                <DropdownBadge
                  label="Continent"
                  options={continentOptions}
                  selectedValue={
                    selectedContinent ? continentLabel : "Select Continent"
                  }
                  isOpen={openDropdown === "continent"}
                  onToggle={() => handleDropdownToggle("continent")}
                  onSelect={(value) => {
                    setSelectedContinent(value);
                    setSelectedCountry("");
                    setSelectedLocation("");
                    setOpenDropdown(null);
                    navigateToManualSearchStep({ continent: value });
                  }}
                  tourId="manual-search-continent-filter"
                />

                <DropdownBadge
                  label="Country"
                  options={countryOptions}
                  selectedValue={
                    selectedCountry ? countryLabel : "Select Country"
                  }
                  isOpen={openDropdown === "country"}
                  onToggle={() => handleDropdownToggle("country")}
                  onSelect={(value) => {
                    setSelectedCountry(value);
                    setSelectedLocation("");
                    setOpenDropdown(null);
                    navigateToManualSearchStep({
                      continent: selectedContinent,
                      country: value,
                    });
                  }}
                  disabled={!selectedContinent}
                  tourId="manual-search-country-filter"
                />

                <DropdownBadge
                  label="Location"
                  options={locationOptions}
                  selectedValue={
                    selectedLocation ? locationLabel : "Select Location"
                  }
                  isOpen={openDropdown === "location"}
                  onToggle={() => handleDropdownToggle("location")}
                  onSelect={(value) => {
                    setSelectedLocation(value);
                    setOpenDropdown(null);
                    navigateToSearchResults({
                      continent: selectedContinent,
                      country: selectedCountry,
                      selectedLocation: value,
                    });
                  }}
                  disabled={!selectedCountry}
                  tourId="manual-search-location-filter"
                />
              </div>

              {/* <div className="relative mt-8">
                <p className="text-3xl font-medium leading-snug text-black/85 lg:text-lg font-play">
                  Select one option from each badge above to view matching
                  destinations.
                </p>

                <div className="mt-10 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-6 py-10 text-center text-sm text-slate-500">
                  Results will appear in list view after you complete all
                  filters and click search.
                </div>
              </div> */}
              {/* {typedBottomHeading && (
                <div className="relative mt-8">
                  <p className="text-sm font-medium leading-relaxed text-black/85 lg:text-[0.9rem] font-play">
                    {typedBottomHeading}
                  </p>
                </div>
              )} */}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default AiManualSearch;
