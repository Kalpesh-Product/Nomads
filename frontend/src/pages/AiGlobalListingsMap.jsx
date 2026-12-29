import {
  MenuItem,
  TextField,
  useMediaQuery,
} from "@mui/material";
import { useMutation, useQuery } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import "driver.js/dist/driver.css";
import { Controller, useForm } from "react-hook-form";
import Container from "../components/Container";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import Map from "../components/Map";
import { useDispatch, useSelector } from "react-redux";
import axios from "../utils/axios.js";
import { createDriverGuide, destroyActiveGuide } from "../utils/driverGuide.js";
import renderStars from "../utils/renderStarts.jsx";
import ListingCardsSkeleton from "../components/Skeletons/ListingCardsSkeleton.jsx";
import CardImage from "../components/CardImage";
import SkeletonMap from "../components/Skeletons/SkeletonMap.jsx";
import CategoryShortcutSkeletons from "../components/Skeletons/CategoryShortcutSkeletons.jsx";
import Select from "react-dropdown-select";
import { setFormValues } from "../features/locationSlice.js";
import ListingCard from "../components/ListingCard.jsx";
import { IoSearch } from "react-icons/io5";
import SearchBarCombobox from "../components/SearchBarCombobox.jsx";
import AiSelectedBadgesSearchBar from "../components/AiSelectedBadgesSearchBar.jsx";
import { AnimatePresence, motion } from "motion/react";
import PaginatedGrid from "../components/PaginatedGrid.jsx";
import Seo from "../components/Seo.jsx";
import useAuth from "../hooks/useAuth.js";
import useSpecialUserEmails from "../hooks/useSpecialUserEmails.js";
import { HiOutlineQuestionMarkCircle, HiOutlineX } from "react-icons/hi";
import {
  persistSelectedDestination,
  readSelectedDestination,
} from "../utils/selectedDestinationSession.js";
import {
  dedupeAiSearchBadges,
  buildAiVerticalsSearchBadges,
} from "../utils/aiSearchBarBadges.js";
import {
  getCategoryShortcutIconSrc,
  useCroppedDesktopShortcutIcons,
} from "../utils/categoryShortcutIcons.js";
import { DESTINATION_HIGHLIGHT_FILTERS } from "../data/aiDestinationHighlights.js";
import { navigateBackWithinApp } from "../utils/navigationHistory.js";
import { buildSearchResultsReturnTarget } from "../utils/aiSearchResultsNavigation.js";

const ALL_LISTINGS_CATEGORY = "alllistings";
const VALUE_ADDED_SERVICES_CATEGORY = "valueaddedservices";
const ANNUAL_EVENTS_CATEGORY = "annualevents";
const PLACES_CATEGORY = "places";
const RESTAURANTS_CATEGORY = "restaurants";
const NEWS_CATEGORY = "news";
const BLOGS_CATEGORY = "blogs";
const TYPING_INTERVAL_MS = 2;
const SECOND_HEADING_DELAY_MS = 250;
const THINKING_HEADING_TEXT = "Curating the best results for you";
const CURATED_RESULTS_HEADING_TEXT =
  "Please find below, the best curated results from the options you suggested to me to help you discover and work from the best nomad destinations.";
const VERTICALS_MAP_GUIDE_SEEN_KEY = "wono-verticals-map-guide-seen";
const ARE_GUIDES_TEMPORARILY_DISABLED = false;
const buildListingsSeoFallbackPath = (search = "") => {
  const params = new URLSearchParams(search);
  const category = params.get("category");
  const country = params.get("country");
  const destination = params.get("location") || params.get("state");
  const goal = params.get("goal");
  const continent = params.get("continent");
  const goalOption = params.get("goalOption");
  const supportedSeoCategories = [
    PLACES_CATEGORY,
    ANNUAL_EVENTS_CATEGORY,
    NEWS_CATEGORY,
    BLOGS_CATEGORY,
  ];

  if (category) {
    if (
      !supportedSeoCategories.includes(category) ||
      !country ||
      !destination
    ) {
      return "/verticals";
    }

    return `/listings-list?country=${encodeURIComponent(
      country,
    )}&location=${encodeURIComponent(destination)}&category=${category}`;
  }

  if (country && destination && goal && continent && goalOption) {
    const destinationSeoParams = new URLSearchParams({
      country,
      state: destination,
      goal,
      continent,
      goalOption,
    });

    return `/verticals?${destinationSeoParams.toString()}`;
  }

  return "/verticals";
};
const normalizeContentDestination = (label) =>
  label
    ? label
        .replace(/\+/g, " ")
        .replace(/[\u2010-\u2015\u2212\u{FE63}\u{FF0D}]/gu, "-")
        .trim()
    : "";
const buildExactContentKeyword = (label) => {
  if (!label) return null;
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return `^${escaped}$`;
};
const getAiVerticalsPageStateKey = (country = "", location = "") => {
  const countryKey = country.trim().toLowerCase();
  const locationKey = location.trim().toLowerCase();

  if (!countryKey || !locationKey) return null;
  return `ai-verticals-page-state:${countryKey}:${locationKey}`;
};

const HorizontalScrollWrapper = ({ children, title }) => {
  const scrollRef = React.useRef(null);
  const [showLeft, setShowLeft] = useState(false);
  const [showRight, setShowRight] = useState(true);

  const scroll = (direction) => {
    if (scrollRef.current) {
      const { scrollLeft, clientWidth } = scrollRef.current;
      const scrollTo =
        direction === "left"
          ? scrollLeft - clientWidth * 0.8
          : scrollLeft + clientWidth * 0.8;

      scrollRef.current.scrollTo({ left: scrollTo, behavior: "smooth" });
    }
  };

  const handleScroll = () => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setShowLeft(scrollLeft > 10);
      setShowRight(scrollLeft < scrollWidth - clientWidth - 10);
    }
  };

  useEffect(() => {
    handleScroll();
    window.addEventListener("resize", handleScroll);
    return () => window.removeEventListener("resize", handleScroll);
  }, []);

  return (
    <div className="relative group/scroll mb-6">
      <div className="flex items-center justify-between mb-4 gap-2">
        <h2 className="text-sm sm:text-base md:text-subtitle text-secondary-dark font-semibold truncate leading-tight">
          {title}
        </h2>
      </div>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex flex-nowrap overflow-x-auto snap-x snap-mandatory gap-4 md:gap-5 pb-2 custom-scrollbar-hide"
      >
        {children}
      </div>
    </div>
  );
};

const AiGlobalListingsMap = () => {
  const [favorites, setFavorites] = useState([]);
  const [expandedCategories, setExpandedCategories] = useState([]);
  const location = useLocation();
  const dispatch = useDispatch();
  const formData = useSelector((state) => state.location.formValues);
  const { handleSubmit, control, reset, setValue, getValues, watch } = useForm({
    defaultValues: {
      country: "",
      location: "",
      category: "",
    },
  });
  const { auth } = useAuth();
  const user = auth?.user || {};
  const userId = auth?.user?._id || auth?.user?.id;

  const isMobile = useMediaQuery("(max-width: 767px)");
  const isTablet = useMediaQuery("(max-width: 1024px)");
  const isMobileOrTablet = isMobile || isTablet;

  const selectedCountry = watch("country");
  const selectedState = watch("location");

  const [persistedSearchBarBadges, setPersistedSearchBarBadges] = useState([]);

  const shouldSkipHeadingIntro = Boolean(location.state?.skipHeadingIntro);

  const [typedHeading, setTypedHeading] = useState(() =>
    shouldSkipHeadingIntro ? CURATED_RESULTS_HEADING_TEXT : "",
  );
  const [isSecondHeadingPhase, setIsSecondHeadingPhase] = useState(
    shouldSkipHeadingIntro,
  );
  const [isHeadingSequenceComplete, setIsHeadingSequenceComplete] = useState(
    shouldSkipHeadingIntro,
  );
  const hasAutoStartedVerticalsMapGuideRef = React.useRef(false);
  const useCroppedDesktopShortcuts = useCroppedDesktopShortcutIcons();
  const listingPageStateStorageKey = useMemo(
    () =>
      getAiVerticalsPageStateKey(
        formData?.country || "",
        formData?.location || "",
      ),
    [formData?.country, formData?.location],
  );

  const searchBarBadges = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const selectedStateFromQuery =
      params.get("state") || params.get("location") || "";
    return buildAiVerticalsSearchBadges({
      locationState: location.state,
      fallbackSelectedFilters: {
        goal: "World Ranking",
        continent: formData.continent,
        goalOption: "Most Affordable",
      },
      querySearch: location.search,
      selectedStateValue: selectedStateFromQuery,
      persistedBadges: persistedSearchBarBadges,
    });
  }, [
    formData.continent,
    location.search,
    location.state,
    persistedSearchBarBadges,
  ]);

  const handleSearchBarClear = () => {
    const target = buildSearchResultsReturnTarget(
      location.search,
      location.state,
    );

    navigate(target.pathname, {
      replace: true,
      state: target.state,
    });
  };

  const activeCategoryValue = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const queryCategory = params.get("category");
    const queryHighlight = params.get("highlight");

    return (
      queryCategory ||
      queryHighlight ||
      formData?.category ||
      ALL_LISTINGS_CATEGORY
    );
  }, [formData?.category, location.search]);
  const seoFallbackPath = useMemo(
    () => buildListingsSeoFallbackPath(location.search),
    [location.search],
  );

  useEffect(() => {
    if (shouldSkipHeadingIntro) {
      setTypedHeading(CURATED_RESULTS_HEADING_TEXT);
      setIsSecondHeadingPhase(true);
      setIsHeadingSequenceComplete(true);
      return undefined;
    }

    const params = new URLSearchParams(location.search);
    const restoreKey = getAiVerticalsPageStateKey(
      (params.get("country") || "").trim().toLowerCase(),
      (params.get("state") || params.get("location") || "")
        .trim()
        .toLowerCase(),
    );

    if (typeof window !== "undefined" && restoreKey) {
      const hasSavedPageState = window.sessionStorage.getItem(restoreKey);

      if (hasSavedPageState) {
        setTypedHeading(CURATED_RESULTS_HEADING_TEXT);
        setIsSecondHeadingPhase(true);
        setIsHeadingSequenceComplete(true);
        return undefined;
      }
    }

    let timeoutId;
    let intervalId;
    const typeText = (text, onComplete) => {
      let index = 0;
      setTypedHeading("");
      intervalId = setInterval(() => {
        index += 1;
        setTypedHeading(text.slice(0, index));
        if (index >= text.length) {
          clearInterval(intervalId);
          onComplete?.();
        }
      }, TYPING_INTERVAL_MS);
    };
    setIsSecondHeadingPhase(false);
    setIsHeadingSequenceComplete(false);
    typeText(THINKING_HEADING_TEXT, () => {
      timeoutId = setTimeout(() => {
        setIsSecondHeadingPhase(true);
        typeText(CURATED_RESULTS_HEADING_TEXT, () =>
          setIsHeadingSequenceComplete(true),
        );
      }, SECOND_HEADING_DELAY_MS);
    });
    return () => {
      clearTimeout(timeoutId);
      clearInterval(intervalId);
    };
  }, [location.search, shouldSkipHeadingIntro]);

  // Special users who can see all locations, managed dynamically via the
  // Wono Master Panel's User Access module.
  const specialUserEmails = useSpecialUserEmails();

  const { data: locations = [], isLoading: isLocations } = useQuery({
    queryKey: ["locations", user?.email, specialUserEmails],
    queryFn: async () => {
      try {
        const response = await axios.get("company/company-locations");
        const rawData = Array.isArray(response.data) ? response.data : [];

        const userEmail = user?.email?.toLowerCase();
        const isSpecialUser = specialUserEmails.includes(userEmail);

        if (isSpecialUser) return rawData;

        return rawData
          .map((country) => ({
            ...country,
            states: (country.states || []).filter((s) => s?.isPublic),
          }))
          .filter((country) => (country.states?.length || 0) > 0);
      } catch (error) {
        console.error(error?.response?.data?.message);
        return [];
      }
    },
  });

  const continentOptions = React.useMemo(() => {
    const uniqueContinents = [
      ...new Set(locations.map((item) => item.continent).filter(Boolean)),
    ];
    return uniqueContinents
      .map((cont) => ({
        label: cont.charAt(0).toUpperCase() + cont.slice(1),
        value: cont.toLowerCase(),
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [locations]);

  const selectedContinent = watch("continent");

  const allCountryOptions = React.useMemo(() => {
    let filtered = locations;
    if (selectedContinent) {
      filtered = locations.filter(
        (item) =>
          item.continent?.toLowerCase() === selectedContinent?.toLowerCase(),
      );
    }

    return filtered
      .map((item) => ({
        label: item.country
          ? item.country.charAt(0).toUpperCase() + item.country.slice(1)
          : "",
        value: item.country?.toLowerCase(),
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [locations, selectedContinent]);

  const countryOptions = useMemo(() => allCountryOptions, [allCountryOptions]);

  const filteredLocation = locations.find(
    (item) => item.country?.toLowerCase() === selectedCountry?.toLowerCase(),
  );

  const locationOptions = useMemo(() => {
    return (
      filteredLocation?.states?.map((item) => ({
        label: item.name,
        value: item.name?.toLowerCase(),
      })) || []
    );
  }, [filteredLocation]);

  const selectedLocationLabel = useMemo(() => {
    const routeStateLabel = location.state?.selectedStateLabel;
    const selectedDestination = readSelectedDestination();
    const normalizedCountry = formData?.country?.trim().toLowerCase();
    const normalizedLocation = formData?.location?.trim().toLowerCase();
    const sessionTitle =
      selectedDestination?.country === normalizedCountry &&
      selectedDestination?.city === normalizedLocation
        ? selectedDestination?.title
        : "";

    if (routeStateLabel) return routeStateLabel;
    if (sessionTitle) return sessionTitle;
    if (!formData?.location) return "";
    return (
      locationOptions.find(
        (option) => option.value?.toLowerCase() === normalizedLocation,
      )?.label || formData.location
    );
  }, [
    formData?.country,
    formData?.location,
    location.state?.selectedStateLabel,
    locationOptions,
  ]);

  const countOptions = [
    { label: "1 - 5", value: "1-5" },
    { label: "5 - 10", value: "5-10" },
    { label: "10 - 25", value: "10-25" },
    { label: "25+", value: "25+" },
  ];
  const typeLabels = {
    coworking: "Co-Working Spaces",
    coliving: "Co-Living Spaces",
    hostel: "Hostels",
    workation: "Workation",
    cafe: "Cafes",
    default: (type) => `${type[0].toUpperCase() + type.slice(1)} Spaces`,
  };

  const handleShowMoreClick = (type) => {
    const updatedForm = {
      ...formData,
      category: type,
    };

    dispatch(setFormValues(updatedForm));

    if (isMobileOrTablet) {
      setShowListings(true);
      return;
    }

    navigate(
      `/listings?country=${formData.country}&location=${formData.location}&category=${type}`,
      {
        state: updatedForm,
      },
    );
  };

  const { data: listingsData, isPending: isLisitingLoading } = useQuery({
    queryKey: ["globallistings", formData?.country, formData?.location, userId],
    queryFn: async () => {
      const { country, location } = formData || {};

      const response = await axios.get(
        `company/companiesn?country=${country}&state=${location}&userId=${
          userId || ""
        }`,
      );

      return Array.isArray(response.data)
        ? response.data?.filter((item) => item?.companyType !== "privatestay")
        : [];
    },
    enabled: !!formData?.country && !!formData?.location,
    refetchOnMount: "always",
  });

  const destinationAvailability = normalizeContentDestination(
    new URLSearchParams(location.search).get("state") ||
      new URLSearchParams(location.search).get("location") ||
      formData?.location,
  );
  const destinationContentParams = useMemo(() => {
    if (!destinationAvailability) return undefined;

    return {
      keyword: buildExactContentKeyword(destinationAvailability),
    };
  }, [destinationAvailability]);
  const { data: destinationEventsData = [] } = useQuery({
    queryKey: ["ai-events-availability", destinationAvailability],
    queryFn: async () => {
      const response = await axios.get("/events", {
        params: {
          destination: destinationAvailability,
        },
      });

      return Array.isArray(response.data) ? response.data : [];
    },
    enabled: !!destinationAvailability,
    refetchOnWindowFocus: false,
  });
  const { data: destinationPlacesData = [] } = useQuery({
    queryKey: ["ai-places-availability", destinationAvailability],
    queryFn: async () => {
      const response = await axios.get("/places", {
        params: {
          destination: destinationAvailability,
        },
      });

      return Array.isArray(response.data) ? response.data : [];
    },
    enabled: !!destinationAvailability,
    refetchOnWindowFocus: false,
  });
  const { data: destinationRestaurantsData = [] } = useQuery({
    queryKey: ["ai-restaurants-availability", destinationAvailability, userId],
    queryFn: async () => {
      const response = await axios.get("/restaurants", {
        params: {
          destination: destinationAvailability,
          userId,
        },
      });

      return Array.isArray(response.data) ? response.data : [];
    },
    enabled: !!destinationAvailability,
    refetchOnWindowFocus: false,
  });
  // The backend already applies the visibility rule (isPublic:true for
  // everyone, isActive:true alone for special-access users only) — no
  // client-side isActive filtering on top of that.
  const activeDestinationRestaurants = destinationRestaurantsData;
  const { data: destinationNewsData = [] } = useQuery({
    queryKey: ["ai-news-availability", destinationAvailability],
    queryFn: async () => {
      const response = await axios.get("/news/get-news", {
        params: destinationContentParams,
      });

      return Array.isArray(response.data) ? response.data : [];
    },
    enabled: !!destinationAvailability,
    refetchOnWindowFocus: false,
  });
  const { data: destinationBlogsData = [] } = useQuery({
    queryKey: ["ai-blogs-availability", destinationAvailability],
    queryFn: async () => {
      const response = await axios.get("/blogs/get-blogs", {
        params: destinationContentParams,
      });

      return Array.isArray(response.data) ? response.data : [];
    },
    enabled: !!destinationAvailability,
    refetchOnWindowFocus: false,
  });

  const sortedListings = useMemo(() => {
    if (!listingsData || listingsData.length === 0) return [];
    return [...listingsData].sort(
      (a, b) => (b.ratings || 0) - (a.ratings || 0),
    );
  }, [listingsData]);

  const categoryOptions = useMemo(() => {
    if (isLisitingLoading) {
      return [];
    }

    const visibleDestinationHighlightFilters =
      DESTINATION_HIGHLIGHT_FILTERS.filter((option) => {
        if (option.value === ANNUAL_EVENTS_CATEGORY) {
          return destinationEventsData.length > 0;
        }

        if (option.value === PLACES_CATEGORY) {
          return destinationPlacesData.length > 0;
        }

        if (option.value === RESTAURANTS_CATEGORY) {
          return activeDestinationRestaurants.length > 0;
        }

        if (option.value === NEWS_CATEGORY) {
          return destinationNewsData.length > 0;
        }

        if (option.value === BLOGS_CATEGORY) {
          return destinationBlogsData.length > 0;
        }

        return true;
      });

    if (!listingsData || listingsData.length === 0) {
      return [
        { label: "All Listing", value: ALL_LISTINGS_CATEGORY },
        ...visibleDestinationHighlightFilters,
        {
          label: "Value Adds",
          value: VALUE_ADDED_SERVICES_CATEGORY,
        },
      ];
    }

    const uniqueTypes = [
      ...new Set(
        listingsData
          .filter((item) => item.companyType !== "privatestay")
          .map((item) => item.companyType)
          .filter(Boolean)
          // Temporarily hide Workation from the category icon filters.
          .filter((type) => type !== "workation"),
      ),
    ];

    const labelMap = {
      coworking: "Co-Working",
      coliving: "Co-Living",
      hostel: "Hostels",
      workation: "Workation",
      meetingroom: "Meetings",
      cafe: "Cafes",
      [VALUE_ADDED_SERVICES_CATEGORY]: "Value-Added Services",
    };

    const typeOrder = [
      "coworking",
      "coliving",
      "hostel",
      "workation",
      "meetingroom",
      "cafe",
      VALUE_ADDED_SERVICES_CATEGORY,
    ];

    const result = uniqueTypes
      .map((type) => ({ label: labelMap[type] || type, value: type }))
      .sort((a, b) => typeOrder.indexOf(a.value) - typeOrder.indexOf(b.value));

    return [
      { label: "All Listing", value: ALL_LISTINGS_CATEGORY },
      ...result.filter(
        (option) => option.value !== VALUE_ADDED_SERVICES_CATEGORY,
      ),
      ...visibleDestinationHighlightFilters,
      {
        label: "Value Adds",
        value: VALUE_ADDED_SERVICES_CATEGORY,
      },
    ];
  }, [
    destinationBlogsData.length,
    destinationEventsData.length,
    destinationNewsData.length,
    activeDestinationRestaurants.length,
    destinationPlacesData.length,
    isLisitingLoading,
    listingsData,
  ]);

  const groupedListings = useMemo(
    () =>
      sortedListings?.reduce((acc, item) => {
        if (!acc[item.companyType]) acc[item.companyType] = [];
        acc[item.companyType].push(item);
        return acc;
      }, {}),
    [sortedListings],
  );

  const toggleFavorite = (id) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((fav) => fav !== id) : [...prev, id],
    );
  };

  const navigate = useNavigate();
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [showListings, setShowListings] = useState(false);

  const onSubmit = (data) => {
    locationData(data);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;

    const savedBadges = window.sessionStorage.getItem("aiSearchBarBadges");
    if (!savedBadges) return;

    try {
      const parsedBadges = JSON.parse(savedBadges);
      if (Array.isArray(parsedBadges)) {
        setPersistedSearchBarBadges(dedupeAiSearchBadges(parsedBadges));
      }
    } catch (error) {
      console.error("Failed to restore AI search badges", error);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || searchBarBadges.length < 2) return;

    window.sessionStorage.setItem(
      "aiSearchBarBadges",
      JSON.stringify(searchBarBadges),
    );
  }, [searchBarBadges]);

  useEffect(() => {
    setValue("continent", formData.continent);
    setValue("country", formData.country);
    setValue("location", formData.location);
    setValue("count", formData.count);
  }, [formData, setValue]);

  useEffect(() => {
    persistSelectedDestination({
      continent: formData.continent,
      country: formData.country,
      city: formData.location,
      title: selectedLocationLabel,
    });
  }, [
    formData.continent,
    formData.country,
    formData.location,
    selectedLocationLabel,
  ]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const queryCountry = params.get("country");
    const queryLocation = params.get("state") || params.get("location");
    const queryContinent = params.get("continent");
    const queryCategory =
      params.get("category") || params.get("highlight") || "";

    const breadcrumbFilters = location.state?.breadcrumbFilters;

    const normalizeValue = (value) =>
      typeof value === "string" ? value.trim().toLowerCase() : value;

    const normalizedContinent = normalizeValue(
      breadcrumbFilters?.continent || queryContinent,
    );
    const normalizedCountry = normalizeValue(
      breadcrumbFilters?.country || queryCountry,
    );
    const normalizedLocation = normalizeValue(
      breadcrumbFilters?.location || queryLocation,
    );

    if (!normalizedCountry || !normalizedLocation) return;

    const resolvedContinent =
      normalizedContinent ||
      normalizeValue(
        locations.find(
          (item) => normalizeValue(item.country) === normalizedCountry,
        )?.continent,
      );

    if (
      resolvedContinent === normalizeValue(formData.continent) &&
      normalizedCountry === normalizeValue(formData.country) &&
      normalizedLocation === normalizeValue(formData.location) &&
      queryCategory === (formData.category || "")
    ) {
      return;
    }

    const nextFormValues = {
      ...formData,
      continent: resolvedContinent || "",
      country: normalizedCountry || "",
      location: normalizedLocation || "",
      category: queryCategory,
    };

    dispatch(setFormValues(nextFormValues));
  }, [dispatch, formData, location.state, location.search, locations]);

  const { mutate: locationData, isPending: isLocation } = useMutation({
    mutationFn: async (data) => {
      dispatch(setFormValues(data));
      navigate(`/verticals?country=${data.country}&location=${data.location}`);
      setShowMobileSearch(false);
    },
    onSuccess: () => {
      console.log("success");
    },
    onError: () => {
      console.log("error");
    },
  });

  const handleCategoryClick = (categoryValue) => {
    const currentFormData = getValues();

    if (!currentFormData.country || !currentFormData.location) {
      alert("Please select Country and Location first.");
      return;
    }

    if (categoryValue === ALL_LISTINGS_CATEGORY) {
      dispatch(setFormValues({ ...currentFormData, category: "" }));
      setShowListings(false);
      setShowMobileSearch(false);

      navigate(
        `/verticals?view=map&country=${currentFormData.country}&location=${currentFormData.location}`,
        {
          state: {
            ...location.state,
            selectedStateLabel: selectedLocationLabel,
            category: "",
            skipHeadingIntro: true,
            searchBarBadges,
          },
        },
      );
      return;
    }

    if (
      DESTINATION_HIGHLIGHT_FILTERS.some(
        (filter) =>
          filter.value === categoryValue &&
          categoryValue !== ANNUAL_EVENTS_CATEGORY &&
          categoryValue !== PLACES_CATEGORY &&
          categoryValue !== RESTAURANTS_CATEGORY &&
          categoryValue !== NEWS_CATEGORY &&
          categoryValue !== BLOGS_CATEGORY,
      )
    ) {
      const params = new URLSearchParams({
        country: currentFormData.country,
        location: currentFormData.location,
        highlight: categoryValue,
      });
      navigate(`/verticals?${params.toString()}`, {
        state: {
          ...location.state,
          selectedStateLabel: selectedLocationLabel,
          skipHeadingIntro: true,
          searchBarBadges,
        },
      });
      return;
    }

    const normalizedCategoryValue = categoryValue;

    dispatch(
      setFormValues({ ...currentFormData, category: normalizedCategoryValue }),
    );

    if (
      isMobileOrTablet &&
      categoryValue !== VALUE_ADDED_SERVICES_CATEGORY &&
      categoryValue !== ANNUAL_EVENTS_CATEGORY &&
      normalizedCategoryValue !== PLACES_CATEGORY &&
      categoryValue !== RESTAURANTS_CATEGORY &&
      categoryValue !== NEWS_CATEGORY &&
      categoryValue !== BLOGS_CATEGORY
    ) {
      setShowListings(true);
      // Optional: Clear mobile search if open
      setShowMobileSearch(false);
      return;
    }

    const state = {
      ...currentFormData,
      category: normalizedCategoryValue,
    };

    setShowMobileSearch(false);
    setShowListings(false);

    const listingsPath =
      categoryValue === VALUE_ADDED_SERVICES_CATEGORY ||
      categoryValue === ANNUAL_EVENTS_CATEGORY ||
      normalizedCategoryValue === PLACES_CATEGORY ||
      categoryValue === RESTAURANTS_CATEGORY ||
      categoryValue === NEWS_CATEGORY ||
      categoryValue === BLOGS_CATEGORY
        ? "/listings-list"
        : "/listings";

    navigate(
      `${listingsPath}?country=${currentFormData.country}&location=${currentFormData.location}&category=${state.category}`,
      {
        state: {
          country: currentFormData.country,
          location: currentFormData.location,
          category: normalizedCategoryValue,
          selectedStateLabel: selectedLocationLabel,
          skipHeadingIntro: true,
          searchBarBadges,
        },
      },
    );
  };

  const handleListingNavigation = (item) => {
    if (listingPageStateStorageKey) {
      window.sessionStorage.setItem(
        listingPageStateStorageKey,
        JSON.stringify({
          from: "map",
          savedAt: Date.now(),
        }),
      );
    }

    navigate(`/listings/${encodeURIComponent(item.companyName)}`, {
      state: {
        breadcrumbLoading: true,
        companyId: item.companyId,
        businessId: item.businessId,
        type: item.companyType || "ss",
        sourceView: "map",
        searchOrigin: location.state?.searchOrigin,
        searchContext: location.state?.searchContext,
        selectedStateLabel: selectedLocationLabel,
        selectedFilters: location.state?.selectedFilters,
        searchBarBadges,
        breadcrumbFilters: {
          continent:
            formData?.continent ||
            location.state?.breadcrumbFilters?.continent ||
            "",
          country:
            formData?.country ||
            location.state?.breadcrumbFilters?.country ||
            "",
          location:
            formData?.location ||
            location.state?.breadcrumbFilters?.location ||
            "",
        },
        returnTo: {
          pathname: "/verticals",
          search: location.search,
        },
      },
    });
  };

  // Desktop keeps the placeholders up until the heading has finished typing.
  const showDesktopSkeleton = isLisitingLoading || !isHeadingSequenceComplete;

  const forMapsData = useMemo(
    () =>
      isLisitingLoading
        ? []
        : listingsData.map((item) => ({
            ...item,
            id: item._id,
            lat: item.latitude,
            lng: item.longitude,
            name: item.companyName,
            location: item.city,
            reviews: item.totalReviews || item.reviewCount || 0,
            rating: item.ratings || 0,
            image:
              item.images?.[0]?.url ||
              "https://biznest.co.in/assets/img/projects/subscription/Managed%20Workspace.webp",
          })),
    [isLisitingLoading, listingsData],
  );

  const startVerticalsMapGuide = React.useCallback(() => {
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
        selector: '[data-tour="verticals-map-category-strip"]',
        popover: {
          title: "Filter by category",
          description:
            "Use this strip to filter what appears in the map view by listing type and local content.",
          side: "bottom",
          align: "center",
        },
      },
      {
        selector: '[data-tour="verticals-map-section"]',
        popover: {
          title: "Explore the map",
          description:
            "Use the map to browse destination listings by where they are located.",
          side: "left",
          align: "center",
        },
      },
      {
        selector: '[data-tour="verticals-list-view-link"]',
        popover: {
          title: "Switch to List View",
          description:
            "Use List View to compare the same destination results as cards.",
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
      guideSeenKey: VERTICALS_MAP_GUIDE_SEEN_KEY,
    });

    guide?.drive();
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      ARE_GUIDES_TEMPORARILY_DISABLED ||
      !isHeadingSequenceComplete ||
      isLisitingLoading ||
      hasAutoStartedVerticalsMapGuideRef.current ||
      window.localStorage.getItem(VERTICALS_MAP_GUIDE_SEEN_KEY) === "1"
    ) {
      return undefined;
    }

    hasAutoStartedVerticalsMapGuideRef.current = true;

    const guideDelay = window.setTimeout(() => {
      startVerticalsMapGuide();
    }, 700);

    return () => {
      window.clearTimeout(guideDelay);
    };
  }, [isHeadingSequenceComplete, isLisitingLoading, startVerticalsMapGuide]);

  return (
    <>
      <Seo fallbackPath={seoFallbackPath} image="/images/map-preview.jpeg" />

      {/* ==================== DESKTOP VIEW (lg and above) ==================== */}
      <div className="hidden lg:flex flex-col gap-6">
        <div className="min-w-[75%] max-w-[80rem] lg:max-w-none mx-0 lg:mx-auto px-1 sm:px-6 lg:px-0 w-full">
          <AiSelectedBadgesSearchBar
            badges={searchBarBadges}
            stateLabel={selectedLocationLabel}
            onBack={() => navigateBackWithinApp(navigate)}
            onClear={handleSearchBarClear}
            heading={
              <div className="mt-0 mb-5 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <p className="flex items-center gap-2 text-sm font-medium leading-snug text-black/85 lg:text-[0.8rem] font-play">
                  {!isSecondHeadingPhase && (
                    <span
                      className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-black border-b-transparent"
                      aria-hidden="true"
                    />
                  )}
                  {typedHeading}
                </p>
                {/* Guide button hidden for now. Uncomment when guides should be manually accessible again.
                <button
                  type="button"
                  onClick={startVerticalsMapGuide}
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
            }
            className="mb-2"
            fullWidth
          />
        </div>
        <div
          className="flex mx-auto min-w-[75%] w-full max-w-[80rem] lg:max-w-none flex-col gap-4 px-1 sm:px-6 lg:px-0"
        >
          <div className="w-full px-0">
            <div className="flex flex-col gap-4 justify-between items-center w-full h-full">
              <div className="w-full pb-4">
                <div
                  data-tour="verticals-map-category-strip"
                  className="flex justify-between items-center"
                >
                  {showDesktopSkeleton && (
                    <CategoryShortcutSkeletons
                      itemClassName="px-1 py-2 flex items-center justify-center w-full"
                      iconBoxClassName="h-10 w-full"
                      labelClassName="w-14"
                    />
                  )}
                  {/* Mounted but hidden behind the placeholders so the icons load early. */}
                  {!isLisitingLoading &&
                    categoryOptions.map((cat) => {
                      const iconSrc = getCategoryShortcutIconSrc(
                        cat.value,
                        useCroppedDesktopShortcuts,
                      );
                      const isActive = activeCategoryValue === cat.value;
                      return (
                        <button
                          key={cat.value}
                          type="button"
                          onClick={() => handleCategoryClick(cat.value)}
                          className={`${
                            showDesktopSkeleton ? "hidden" : "flex"
                          } text-black px-1 py-2 hover:text-black transition items-center justify-center w-full`}
                        >
                          <div className="h-10 w-full flex flex-col gap-0 items-center">
                            {iconSrc ? (
                              <CardImage
                                useCardCopy={false}
                                src={iconSrc}
                                alt={cat.label}
                                wrapperClassName="h-10 w-full shrink-0 rounded-md"
                                className="h-full w-full object-contain"
                              />
                            ) : null}
                            <span
                              className={`text-tiny border-b-2 pb-1 pt-1 ${
                                isActive
                                  ? "border-primary-blue text-primary-blue"
                                  : "border-transparent text-black"
                              }`}
                            >
                              {cat.label}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* <form
                onSubmit={handleSubmit(onSubmit)}
                className="flex justify-around md:w-full lg:w-full border-2 bg-gray-50 rounded-full p-0 items-center"
              >
                <Controller
                  name="continent"
                  control={control}
                  render={({ field }) => (
                    <SearchBarCombobox
                      value={field.value}
                      onChange={field.onChange}
                      options={continentOptions}
                      label="Select Continent"
                      placeholder="Select continent"
                      className="w-full"
                    />
                  )}
                />
                <div className="w-px h-10 bg-gray-300 mx-2 my-auto" />
                <Controller
                  name="country"
                  control={control}
                  render={({ field }) => (
                    <SearchBarCombobox
                      value={field.value}
                      onChange={field.onChange}
                      options={countryOptions}
                      label="Select Country"
                      placeholder="Select aspiring destination"
                      disabled={!selectedContinent}
                      className="w-full"
                    />
                  )}
                />
                <div className="w-px h-10 bg-gray-300 mx-2 my-auto" />
                <Controller
                  name="location"
                  control={control}
                  render={({ field }) => (
                    <SearchBarCombobox
                      value={field.value}
                      onChange={field.onChange}
                      label="Select Location"
                      options={locationOptions}
                      placeholder="Select area within country"
                      disabled={!selectedCountry}
                      className="w-full"
                    />
                  )}
                />
                <div className="w-px h-10 bg-gray-300 mx-2 my-auto" />
                <Controller
                  name="count"
                  control={control}
                  render={({ field }) => (
                    <SearchBarCombobox
                      value={field.value}
                      onChange={field.onChange}
                      options={countOptions}
                      label="Select Count"
                      placeholder="Booking for no. of Nomads"
                      disabled={!selectedState}
                      className="w-full"
                    />
                  )}
                />
                <button
                  type="submit"
                  className="w-fit h-full bg-[#FF5757] text-white p-5 text-subtitle rounded-full"
                >
                  <IoSearch />
                </button>
              </form> */}
            </div>
          </div>
        </div>

        <div>
          <Container padding={false} className="lg:!max-w-none">
            <div className="">
              <div className="border-t border-gray-300 mt-0 mb-6" />
              <h1 className="text-sm sm:text-base md:text-subtitle text-secondary-dark font-semibold truncate leading-tight mt-6 mb-2">
                All listings in {selectedLocationLabel || "Unknown"}
              </h1>
              <div className="font-semibold text-md grid grid-cols-9 gap-4 pt-3">
                <div className="custom-scrollbar-hide col-span-5">
                  {showDesktopSkeleton ? (
                    <ListingCardsSkeleton
                      sections={1}
                      cardsPerSection={9}
                      showTitle={false}
                      className="grid grid-cols-3 gap-2 gap-x-5"
                    />
                  ) : (
                    <div className="col-span-full mb-6">
                      <PaginatedGrid
                        data={sortedListings}
                        allowScroll={false}
                        entriesPerPage={9}
                        persistPage={true}
                        persistKey="verticalsListingsPage"
                        columns={`grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-5`}
                        renderItem={(item, index) => (
                          <motion.div
                            key={item._id}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.4,
                              delay: index * 0.1,
                              ease: "easeOut",
                            }}
                          >
                            <ListingCard
                              item={item}
                              showVertical={true}
                              handleNavigation={() =>
                                handleListingNavigation(item)
                              }
                            />
                          </motion.div>
                        )}
                      />
                    </div>
                  )}
                </div>
                <div
                  data-tour="verticals-map-section"
                  className="col-span-4 sticky top-24 h-screen lg:h-[68%] pb-10"
                >
                  <div className="relative rounded-xl h-full overflow-hidden">
                    {showDesktopSkeleton && (
                      <div className="absolute inset-0 z-10">
                        <SkeletonMap />
                      </div>
                    )}
                    {isLisitingLoading ? null : forMapsData?.length ? (
                      <Map locations={forMapsData} />
                    ) : (
                      <div className="h-full flex items-center justify-center text-gray-500 text-sm border border-dotted rounded-lg">
                        Map data not available.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </Container>
        </div>
      </div>

      {/* ==================== MOBILE/TABLET VIEW (below lg) ==================== */}
      <div className="lg:hidden flex flex-col gap-2">
        {/* Floating Search Bar & Collection Chips - Always Visible */}
        {!showMobileSearch && (
          <div className="fixed top-[70px] left-0 right-0 z-[1001] flex flex-col items-center gap-2 px-4 pointer-events-none">
            {/* Floating Search Bar */}
            <div className="pointer-events-auto mx-auto flex min-h-[46px] w-full max-w-[366px] items-center rounded-full border bg-white px-3 py-2 shadow-[0_5px_14px_rgba(0,0,0,0.12)]">
              <div className="flex flex-1 items-center gap-1 overflow-x-auto pr-2 custom-scrollbar-hide">
                {dedupeAiSearchBadges(searchBarBadges).map(
                  (badgeLabel, index) => (
                    <span
                      key={`${badgeLabel}-${index}`}
                      className="inline-flex min-h-[26px] w-max shrink-0 items-center justify-center rounded-full border border-black/25 px-2.5 py-1 text-center text-[9px] font-medium leading-tight text-black/85"
                    >
                      <span className="whitespace-nowrap">{badgeLabel}</span>
                    </span>
                  ),
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSearchBarClear}
                  aria-label="Clear search"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 text-black/70 transition-colors hover:bg-black/5 hover:text-black"
                >
                  <HiOutlineX size={20} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowMobileSearch(true)}
                  aria-label="Open search"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-black/90 transition-colors hover:bg-black/5"
                >
                  <IoSearch size={26} />
                </button>
              </div>
            </div>

            {/* Collection/Category Chips */}
            <div
              data-tour="verticals-map-category-strip"
              className="pointer-events-auto w-full max-w-[450px] flex overflow-x-auto gap-2 pb-2 scrollbar-hide scroll-smooth snap-x"
            >
              {[
                { label: "All", value: ALL_LISTINGS_CATEGORY },
                ...categoryOptions.filter(
                  (cat) => cat.value !== ALL_LISTINGS_CATEGORY,
                ),
              ].map((cat) => {
                const isActive = cat.value === activeCategoryValue;
                return (
                  <button
                    key={cat.value}
                    onClick={() => handleCategoryClick(cat.value)}
                    className={`flex-shrink-0 snap-start px-4 py-1.5 rounded-full text-[11px] font-semibold shadow-md transition-colors ${
                      isActive
                        ? "bg-blue-50 border border-primary-blue text-primary-blue"
                        : "bg-white/95 backdrop-blur-md border border-gray-200 text-gray-800 hover:bg-gray-50"
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Mobile Search Modal */}
        <AnimatePresence>
          {showMobileSearch && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-[1002] flex items-start justify-center lg:hidden bg-white"
            >
              <motion.div className="bg-white shadow-2xl overflow-auto p-4 rounded-b-3xl h-screen w-full">
                <div className="flex justify-between items-center mb-10">
                  <div>&nbsp;</div>
                  <h3 className="text-xl font-semibold">Search</h3>
                  <button
                    onClick={() => {
                      setShowMobileSearch(false);
                    }}
                    className="text-gray-500 text-xl p-2 hover:bg-gray-100 rounded-full transition-colors"
                  >
                    &times;
                  </button>
                </div>
                {/* <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                  <Controller
                    name="continent"
                    control={control}
                    render={({ field }) => (
                      <SearchBarCombobox
                        value={field.value}
                        onChange={field.onChange}
                        options={continentOptions}
                        label="Select Continent"
                        placeholder="Select continent"
                        className="w-full"
                      />
                    )}
                  />
                  <Controller
                    name="country"
                    control={control}
                    render={({ field }) => (
                      <SearchBarCombobox
                        value={field.value}
                        onChange={field.onChange}
                        options={countryOptions}
                        label="Select Country"
                        placeholder="Select aspiring destination"
                        disabled={!selectedContinent}
                        className="w-full"
                      />
                    )}
                  />
                  <Controller
                    name="location"
                    control={control}
                    render={({ field }) => (
                      <SearchBarCombobox
                        value={field.value}
                        onChange={field.onChange}
                        label="Select Location"
                        options={locationOptions}
                        placeholder="Select area within country"
                        disabled={!selectedCountry}
                        className="w-full"
                      />
                    )}
                  />
                  <Controller
                    name="count"
                    control={control}
                    render={({ field }) => (
                      <SearchBarCombobox
                        value={field.value}
                        onChange={field.onChange}
                        options={countOptions}
                        label="Select Count"
                        placeholder="Booking for no. of Nomads"
                        disabled={!selectedState}
                        className="w-full"
                      />
                    )}
                  />
                  <button
                    type="submit"
                    className="w-full bg-[#FF5757] text-white py-5 rounded-full"
                  >
                    <IoSearch className="inline mr-2" />
                    Search
                  </button>
                </form> */}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Map Container */}
        <Container padding={false} className="lg:!max-w-none">
          <div className="pt-16">
            {" "}
            {/* Add padding to account for floating search bar */}
            <div className="font-semibold text-md grid grid-cols-9 gap-4 pt-3">
              <div
                data-tour="verticals-map-section"
                className="col-span-full fixed inset-0 lg:relative lg:inset-auto h-screen pb-10 z-40"
              >
                <div className="h-full w-full rounded-xl overflow-hidden">
                  {isLisitingLoading ? (
                    <SkeletonMap />
                  ) : forMapsData?.length ? (
                    <Map locations={forMapsData} />
                  ) : (
                    <div className="h-full flex items-center justify-center text-gray-500 text-sm border border-dotted rounded-lg">
                      Map data not available.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </Container>

        {/* Bottom Sheet Listings */}
        <AnimatePresence>
          {!showMobileSearch && (
            <motion.div
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={0.05}
              onDragEnd={(_, info) => {
                const isDraggingDown =
                  info.offset.y > 60 || info.velocity.y > 600;
                const isDraggingUp =
                  info.offset.y < -60 || info.velocity.y < -600;
                if (isDraggingDown) {
                  setShowListings(false);
                } else if (isDraggingUp) {
                  setShowListings(true);
                }
              }}
              initial={{ y: "100%" }}
              animate={{
                y: showListings ? "0%" : "40%",
              }}
              exit={{ y: "100%" }}
              transition={{
                type: "spring",
                damping: 30,
                stiffness: 300,
                velocity: 2,
              }}
              className={`fixed bottom-0 left-0 right-0 bg-white shadow-[0_-8px_30px_rgb(0,0,0,0.12)] z-[1100] px-6 rounded-t-[24px] lg:hidden ${
                showListings ? "h-[calc(100vh-180px)]" : "h-[25vh]"
              }`}
            >
              <div
                className="flex justify-center py-4 sticky top-0 z-10 bg-white cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowListings((prev) => !prev);
                }}
              >
                <div className="w-12 h-1.5 rounded-full bg-gray-300"></div>
              </div>

              <div
                className={`custom-scrollbar-hide py-6 overscroll-contain transition-all duration-300 ${
                  showListings
                    ? "overflow-y-auto h-[calc(75vh-70px)]"
                    : "overflow-hidden mb-10"
                }`}
                style={{
                  WebkitOverflowScrolling: "touch",
                  touchAction: "pan-y",
                }}
              >
                {/* Changes Start: Conditional rendering for Drawer content */}
                {formData?.category ? (
                  <div className="pb-20">
                    <div className="flex justify-between items-center mb-4">
                      <h2 className="text-sm sm:text-base md:text-subtitle text-secondary-dark font-semibold truncate leading-tight">
                        {`Popular ${categoryOptions.find((c) => c.value === formData.category)?.label || "Listings"} in ${
                          selectedLocationLabel || "Unknown"
                        }`}
                      </h2>
                    </div>
                    {isLisitingLoading
                      ? (
                          <ListingCardsSkeleton
                            sections={1}
                            cardsPerSection={6}
                            showTitle={false}
                            className="grid grid-cols-2 gap-3 md:grid-cols-3"
                          />
                        )
                      : (() => {
                          const filteredItems = listingsData.filter(
                            (item) => item.companyType === formData.category,
                          );
                          return filteredItems.length > 0 ? (
                            <div className="pb-1">
                              <PaginatedGrid
                                data={filteredItems}
                                entriesPerPage={isMobile ? 10 : 12}
                                scrollToTop={false}
                                columns={`grid-cols-2 md:grid-cols-3 gap-3`}
                                renderItem={(item, index) => (
                                  <ListingCard
                                    key={item._id}
                                    item={item}
                                    showVertical={true}
                                    handleNavigation={() =>
                                      handleListingNavigation(item)
                                    }
                                  />
                                )}
                              />
                            </div>
                          ) : (
                            <div className="text-center py-10 text-gray-500">
                              No listings found for this category.
                            </div>
                          );
                        })()}
                  </div>
                ) : (
                  // Existing Grouped View
                  <>
                    {isLisitingLoading ? (
                      <ListingCardsSkeleton
                        className="flex gap-4 overflow-hidden"
                        itemClassName="w-[calc(85%-0.5rem)] flex-shrink-0 md:w-[calc(33.33%-1.25rem)]"
                      />
                    ) : groupedListings &&
                      Object.keys(groupedListings).length > 0 ? (
                      Object.entries(groupedListings).map(([type, items]) => {
                        const prioritizedCompanies = ["MeWo", "BIZ Nest"];
                        const sortedItems = items.sort((a, b) => {
                          const aPriority = prioritizedCompanies.includes(
                            a.companyName,
                          )
                            ? 0
                            : 1;
                          const bPriority = prioritizedCompanies.includes(
                            b.companyName,
                          )
                            ? 0
                            : 1;
                          // Verified businesses come ahead of unverified
                          // ones within this vertical's section, same as
                          // the single-vertical listings page.
                          const aVerified = a.isVerified ? 0 : 1;
                          const bVerified = b.isVerified ? 0 : 1;
                          return (
                            aPriority - bPriority ||
                            aVerified - bVerified ||
                            (b.ratings || 0) - (a.ratings || 0)
                          );
                        });

                        const hasMore = sortedItems.length > 5;
                        const itemsToShow = hasMore
                          ? sortedItems.slice(0, 5)
                          : sortedItems;
                        const location =
                          formData?.location?.charAt(0).toUpperCase() +
                          formData?.location?.slice(1);

                        const sectionTitle = `Popular ${
                          typeLabels[type] || typeLabels.default(type)
                        } in ${location || ""}`;

                        return (
                          <HorizontalScrollWrapper
                            key={type}
                            title={sectionTitle}
                          >
                            {itemsToShow.map((item) => (
                              <div
                                key={item._id}
                                className="w-[calc(85%-0.5rem)] md:w-[calc(33.33%-1.25rem)] lg:w-[calc(20%-1.5rem)] flex-shrink-0 snap-start"
                              >
                                <ListingCard
                                  item={item}
                                  handleNavigation={() =>
                                    handleListingNavigation(item)
                                  }
                                />
                              </div>
                            ))}
                            {hasMore && (
                              <div className="w-[calc(85%-0.5rem)] md:w-[calc(33.33%-1.25rem)] lg:w-[calc(20%-1.5rem)] flex-shrink-0 snap-start">
                                <button
                                  onClick={() => handleShowMoreClick(type)}
                                  className="w-full aspect-square border-2 border-gray-100 rounded-3xl flex flex-col items-center justify-start pt-12 gap-3 hover:border-primary-blue hover:shadow-md transition-all bg-gray-50/30 group"
                                >
                                  <div className="w-16 h-16 rounded-full bg-gray-50 flex items-center justify-center group-hover:bg-gray-100 transition-colors">
                                    <svg
                                      xmlns="http://www.w3.org/2000/svg"
                                      fill="none"
                                      viewBox="0 0 24 24"
                                      strokeWidth={2}
                                      stroke="currentColor"
                                      className="w-8 h-8 text-gray-400 group-hover:text-gray-600"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3"
                                      />
                                    </svg>
                                  </div>
                                  <span className="text-lg font-medium text-gray-600 group-hover:text-gray-900">
                                    View All
                                  </span>
                                </button>
                              </div>
                            )}
                          </HorizontalScrollWrapper>
                        );
                      })
                    ) : (
                      <div className="col-span-full text-center text-sm text-gray-500 border border-dotted rounded-lg p-4">
                        No listings found.
                      </div>
                    )}
                  </>
                )}
                {/* Changes End */}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Floating List Toggle Button (Mobile Only) */}
      <div className="lg:hidden fixed bottom-8 left-1/2 -translate-x-1/2 z-[1200]">
        <button
          onClick={() => {
            destroyActiveGuide();
            navigate(
              `/verticals?country=${formData?.country}&location=${formData?.location}`,
              {
                state: {
                  ...location.state,
                  selectedStateLabel: selectedLocationLabel,
                  selectedFilters: location.state?.selectedFilters,
                  searchBarBadges,
                  breadcrumbFilters: {
                    continent:
                      formData?.continent ||
                      location.state?.breadcrumbFilters?.continent ||
                      "",
                    country:
                      formData?.country ||
                      location.state?.breadcrumbFilters?.country ||
                      "",
                    location:
                      formData?.location ||
                      location.state?.breadcrumbFilters?.location ||
                      "",
                  },
                },
              },
            );
          }}
          className="bg-[#222222] text-white px-5 py-3 rounded-full flex items-center gap-2 shadow-xl hover:scale-105 transition-transform active:scale-95"
        >
          <span className="text-sm font-semibold tracking-wide">Show list</span>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 32 32"
            aria-hidden="true"
            role="presentation"
            focusable="false"
            style={{
              display: "block",
              height: "16px",
              width: "16px",
              fill: "white",
            }}
          >
            <path d="M7 10h18v2H7zm0 5h18v2H7zm0 5h18v2H7z"></path>
          </svg>
        </button>
      </div>
    </>
  );
};

export default AiGlobalListingsMap;
