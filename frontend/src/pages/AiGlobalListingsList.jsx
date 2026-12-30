import { MenuItem, TextField } from "@mui/material";
import { useMutation, useQuery } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import "driver.js/dist/driver.css";
import { Controller, useForm } from "react-hook-form";
import { CiSearch } from "react-icons/ci";
import { AiFillStar } from "react-icons/ai";
import { AiOutlineHeart, AiFillHeart } from "react-icons/ai";
import Container from "../components/Container";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";

import Map from "../components/Map";
import { useDispatch, useSelector } from "react-redux";
import axios from "../utils/axios.js";
import { createDriverGuide, destroyActiveGuide } from "../utils/driverGuide.js";
import renderStars from "../utils/renderStarts.jsx";
import ListingCardsSkeleton from "../components/Skeletons/ListingCardsSkeleton.jsx";
import SkeletonMap from "../components/Skeletons/SkeletonMap.jsx";
import CategoryShortcutSkeletons from "../components/Skeletons/CategoryShortcutSkeletons.jsx";
import Select from "react-dropdown-select";
import { setFormValues } from "../features/locationSlice.js";
import ListingCard from "../components/ListingCard.jsx";
import { IoSearch } from "react-icons/io5";
import SearchBarCombobox from "../components/SearchBarCombobox.jsx";
import AiSelectedBadgesSearchBar from "../components/AiSelectedBadgesSearchBar.jsx";
import { AnimatePresence, motion } from "motion/react";
import Seo from "../components/Seo.jsx";
import { buildCategoryPath } from "../utils/listingSeo.js";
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
import AiDestinationHighlightSection from "../components/AiDestinationHighlightSection.jsx";
import RevealGrid from "../components/RevealGrid.jsx";
import { DESTINATION_HIGHLIGHT_FILTERS } from "../data/aiDestinationHighlights.js";
import { navigateBackWithinApp } from "../utils/navigationHistory.js";
import { buildSearchResultsReturnTarget } from "../utils/aiSearchResultsNavigation.js";

// import { LuCircleDollarSign, LuMapPinned } from "react-icons/lu";
// import {
//   HiOutlineCog,
//   HiOutlineKey,
//   HiOutlineUserCircle,
// } from "react-icons/hi";

const ALL_LISTINGS_CATEGORY = "alllistings";
const VALUE_ADDED_SERVICES_CATEGORY = "valueaddedservices";
const ANNUAL_EVENTS_CATEGORY = "annualevents";
const PLACES_CATEGORY = "places";
const RESTAURANTS_CATEGORY = "restaurants";
const NEWS_CATEGORY = "news";
const BLOGS_CATEGORY = "blogs";
// const VALUE_ADDED_SERVICE_CARD_BACKGROUND_IMAGE = "/images/goa-image.jpg";
const VALUE_ADDED_SERVICES_DEFAULT_VISIBLE_COUNT = 5;
const TYPING_INTERVAL_MS = 2;
const SECOND_HEADING_DELAY_MS = 250;
const THINKING_HEADING_TEXT = "Curating the best results for you";
const CURATED_RESULTS_HEADING_TEXT =
  "Please find below, the best curated results from the options you suggested to me to help you discover and work from the best nomad destinations.";
const AI_SCROLL_CONTAINER_ID = "nomad-ai-scroll-container";
const VERTICALS_LIST_GUIDE_SEEN_KEY = "wono-verticals-list-guide-seen";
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

const CategoryShortcutButton = ({
  label,
  iconSrc,
  onClick,
  contentClassName = "flex min-h-[3.5rem] w-full flex-col items-center justify-start gap-1",
  buttonClassName,
  iconBoxClassName,
  imageClassName,
  labelClassName,
}) => {
  const [isIconLoaded, setIsIconLoaded] = useState(false);

  useEffect(() => {
    setIsIconLoaded(false);
  }, [iconSrc]);

  return (
    <button type="button" onClick={onClick} className={buttonClassName}>
      <div className={contentClassName}>
        {iconSrc ? (
          <div className={`relative overflow-hidden ${iconBoxClassName}`}>
            {!isIconLoaded && (
              <div
                className="wono-shimmer absolute inset-0 rounded-md"
                aria-hidden="true"
              />
            )}
            <img
              src={iconSrc}
              alt={label}
              loading="eager"
              decoding="async"
              onLoad={() => setIsIconLoaded(true)}
              onError={() => setIsIconLoaded(true)}
              className={`${imageClassName} transition-opacity duration-200 ${
                isIconLoaded ? "opacity-100" : "opacity-0"
              }`}
            />
          </div>
        ) : null}
        <span className={labelClassName}>{label}</span>
      </div>
    </button>
  );
};

const extractImageFromContent = (content) => {
  const match = content?.match(/<img.*?src=["'](.*?)["']/);
  return match ? match[1] : null;
};
const formatContentDate = (date) => {
  if (!date) return "";

  const parsedDate = new Date(date);
  if (!Number.isNaN(parsedDate.getTime())) {
    const day = String(parsedDate.getDate()).padStart(2, "0");
    const month = String(parsedDate.getMonth() + 1).padStart(2, "0");
    const year = parsedDate.getFullYear();
    return `${day}-${month}-${year}`;
  }

  return String(date).replace(/\//g, "-");
};
const getContentDateTime = (date) => {
  if (!date) return 0;

  const parsedDate = new Date(date);
  if (!Number.isNaN(parsedDate.getTime())) {
    return parsedDate.getTime();
  }

  const normalizedDate = String(date).trim();
  const dateParts = normalizedDate.match(
    /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/,
  );
  if (!dateParts) return 0;

  const [, day, month, year] = dateParts;
  const fallbackDate = new Date(Number(year), Number(month) - 1, Number(day));

  return Number.isNaN(fallbackDate.getTime()) ? 0 : fallbackDate.getTime();
};
const getEngagementScore = (item) =>
  (Number(item.likeCount) || 0) + (Number(item.shareCount) || 0);
const sortContentByLatestDate = (items) =>
  [...items].sort((a, b) => {
    const engagementDiff = getEngagementScore(b) - getEngagementScore(a);
    if (engagementDiff !== 0) return engagementDiff;
    return getContentDateTime(b.date) - getContentDateTime(a.date);
  });
const normalizeContentDestination = (label) =>
  label
    ? label
        .replace(/\+/g, " ")
        .replace(/[\u2010-\u2015\u2212\u{FE63}\u{FF0D}]/gu, "-")
        .trim()
    : "";
const formatDestinationDisplayLabel = (label) =>
  normalizeContentDestination(label)
    .replace(/\s+/g, " ")
    .replace(
      /(^|[\s-])([a-z])/g,
      (_, separator, character) => `${separator}${character.toUpperCase()}`,
    );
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
    <div className="relative group/scroll mb-6 max-sm:mb-4">
      <div className="flex items-center justify-between mb-4 gap-2 max-sm:mb-2 max-sm:group-first/scroll:mb-6">
        <h2 className="text-sm sm:text-base md:text-subtitle text-secondary-dark font-semibold truncate leading-tight">
          {title}
        </h2>
      </div>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex flex-nowrap overflow-x-auto snap-x snap-mandatory gap-4 md:gap-5 pb-2 custom-scrollbar-hide max-sm:gap-3 max-sm:pb-1"
      >
        {children}
      </div>
    </div>
  );
};

const valueAddedServiceItems = [
  {
    label: "ANY VISA SUPPORT",
    path: "/visa-support",
    imageUrl: "/value-adds/any-visa-support.jpg",
  },
  {
    label: "Activation Support",
    path: "/overall-activation-support",
    imageUrl: "/value-adds/overall-activation-support.jpg",
  },
  {
    label: "NEW COMPANY SUPPORT",
    path: "/new-company-setup",
    imageUrl: "/value-adds/new-company-support.jpg",
  },
  {
    label: "ANY CONSULTATION SUPPORT",
    path: "/consultation",
    imageUrl: "/value-adds/any-consultation-support.jpg",
  },
  {
    label: "APPLY FOR JOB",
    badge: "Coming soon",
    imageUrl: "/value-adds/apply-for-job.jpg",
  },
  // {
  //   label: "VIEW LOCATION BLOGS",
  //   path: "/blog",
  //   usesSelectedLocation: true,
  // },
  // {
  //   label: "VIEW LOCATION NEWS",
  //   path: "/news",
  //   usesSelectedLocation: true,
  // },
];

const AiGlobalListingsList = () => {
  const [favorites, setFavorites] = useState([]);
  const [expandedCategories, setExpandedCategories] = useState([]);
  const [isValueAddedServicesExpanded, setIsValueAddedServicesExpanded] =
    useState(false);
  const location = useLocation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const formData = useSelector((state) => state.location.formValues);
  const { handleSubmit, control, reset, setValue, getValues, watch } = useForm({
    defaultValues: {
      continent: "",
      country: "",
      location: "",
      category: "",
      count: "",
    },
  });

  const { auth } = useAuth();
  const user = auth?.user || {};
  const userId = auth?.user?._id || auth?.user?.id;
  const selectedCountry = watch("country");
  const selectedState = watch("location");

  const [persistedSearchBarBadges, setPersistedSearchBarBadges] = useState([]);
  const visibleValueAddedServiceItems = isValueAddedServicesExpanded
    ? valueAddedServiceItems
    : valueAddedServiceItems.slice(
        0,
        VALUE_ADDED_SERVICES_DEFAULT_VISIBLE_COUNT,
      );
  const showValueAddedServicesToggle =
    valueAddedServiceItems.length > VALUE_ADDED_SERVICES_DEFAULT_VISIBLE_COUNT;

  const mobileValueAddedServiceItems = valueAddedServiceItems;
  const shouldSkipHeadingIntro = Boolean(location.state?.skipHeadingIntro);
  const activeCategoryValue = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return (
      params.get("category") ||
      location.state?.category ||
      ALL_LISTINGS_CATEGORY
    );
  }, [location.search, location.state]);
  const seoFallbackPath = useMemo(
    () => buildListingsSeoFallbackPath(location.search),
    [location.search],
  );

  const [typedHeading, setTypedHeading] = useState(() =>
    shouldSkipHeadingIntro ? CURATED_RESULTS_HEADING_TEXT : "",
  );
  const [isSecondHeadingPhase, setIsSecondHeadingPhase] = useState(
    shouldSkipHeadingIntro,
  );
  const [isHeadingSequenceComplete, setIsHeadingSequenceComplete] = useState(
    shouldSkipHeadingIntro,
  );
  const useCroppedDesktopShortcuts = useCroppedDesktopShortcutIcons();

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

  const handleBackNavigation = () => {
    if (location.state?.returnedFromListing) {
      const target = buildSearchResultsReturnTarget(
        location.search,
        location.state,
      );

      navigate(target.pathname, {
        state: target.state,
      });
      return;
    }

    navigateBackWithinApp(navigate);
  };

  const headingSequenceKey = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const country = (params.get("country") || "").trim().toLowerCase();
    const selectedLocation = (
      params.get("state") ||
      params.get("location") ||
      ""
    )
      .trim()
      .toLowerCase();

    return JSON.stringify([country, selectedLocation]);
  }, [location.search]);

  useEffect(() => {
    const [currentCountry = "", currentLocation = ""] =
      JSON.parse(headingSequenceKey);

    if (shouldSkipHeadingIntro) {
      setTypedHeading(CURATED_RESULTS_HEADING_TEXT);
      setIsSecondHeadingPhase(true);
      setIsHeadingSequenceComplete(true);
      return undefined;
    }

    if (typeof window !== "undefined" && currentCountry && currentLocation) {
      const restoreKey = getAiVerticalsPageStateKey(
        currentCountry,
        currentLocation,
      );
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
        typeText(CURATED_RESULTS_HEADING_TEXT, () => {
          setIsHeadingSequenceComplete(true);
        });
      }, SECOND_HEADING_DELAY_MS);
    });

    return () => {
      clearTimeout(timeoutId);
      clearInterval(intervalId);
    };
  }, [headingSequenceKey, shouldSkipHeadingIntro]);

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

    if (routeStateLabel) return formatDestinationDisplayLabel(routeStateLabel);
    if (sessionTitle) return formatDestinationDisplayLabel(sessionTitle);
    if (!formData?.location) return "";
    return formatDestinationDisplayLabel(
      locationOptions.find(
        (option) => option.value?.toLowerCase() === normalizedLocation,
      )?.label || formData.location,
    );
  }, [
    formData?.country,
    formData?.location,
    location.state?.selectedStateLabel,
    locationOptions,
  ]);
  const contentDestination = normalizeContentDestination(formData?.location);
  const { data: blogsData } = useQuery({
    queryKey: ["blogs", contentDestination],
    queryFn: async () => {
      const response = await axios.get("/blogs/get-blogs", {
        params: {
          keyword: buildExactContentKeyword(contentDestination),
        },
      });

      return response.data;
    },
    enabled: !!contentDestination,
    refetchOnWindowFocus: false,
  });
  const { data: newsData } = useQuery({
    queryKey: ["ai-news", contentDestination],
    queryFn: async () => {
      const response = await axios.get("/news/get-news", {
        params: {
          keyword: buildExactContentKeyword(contentDestination),
        },
      });

      return response.data;
    },
    enabled: !!contentDestination,
    refetchOnWindowFocus: false,
  });
  const { data: eventsData } = useQuery({
    queryKey: ["ai-events", contentDestination],
    queryFn: async () => {
      const response = await axios.get("/events", {
        params: {
          destination: contentDestination,
        },
      });

      return response.data;
    },
    enabled: !!contentDestination,
    refetchOnWindowFocus: false,
  });
  const { data: placesData } = useQuery({
    queryKey: ["ai-places", contentDestination],
    queryFn: async () => {
      const response = await axios.get("/places", {
        params: {
          destination: contentDestination,
        },
      });

      return response.data;
    },
    enabled: !!contentDestination,
    refetchOnWindowFocus: false,
  });
  const { data: restaurantsData } = useQuery({
    queryKey: ["ai-restaurants", contentDestination, userId],
    queryFn: async () => {
      const response = await axios.get("/restaurants", {
        params: {
          destination: contentDestination,
          userId,
        },
      });

      return response.data;
    },
    enabled: !!contentDestination,
    refetchOnWindowFocus: false,
  });
  const popularLocationBlogs = useMemo(
    () =>
      sortContentByLatestDate(Array.isArray(blogsData) ? blogsData : []).map(
        (blog) => ({
          ...blog,
          id: blog.guid || blog._id || blog.mainTitle,
          title: blog.mainTitle || blog.title,
          image:
            blog.mainImage ||
            extractImageFromContent(blog.content || blog.description),
          location: blog.author || "Author",
          meta: formatContentDate(blog.date),
          description: blog.mainContent || blog.description,
        }),
      ),
    [blogsData],
  );
  const popularLocationNews = useMemo(
    () =>
      sortContentByLatestDate(Array.isArray(newsData) ? newsData : []).map(
        (newsItem) => ({
          ...newsItem,
          id: newsItem.guid || newsItem._id || newsItem.mainTitle,
          title: newsItem.mainTitle || newsItem.title,
          image:
            newsItem.mainImage ||
            extractImageFromContent(newsItem.content || newsItem.description),
          location: newsItem.author || newsItem.source || "Source",
          meta: formatContentDate(newsItem.date),
          description: newsItem.mainContent || newsItem.description,
        }),
      ),
    [newsData],
  );
  const popularLocationEvents = useMemo(
    () =>
      (Array.isArray(eventsData) ? eventsData : []).map((event) => ({
        ...event,
        id: event._id || event.serialNumber || event.eventName,
        title: event.eventName,
        image: event.mainImage,
        location: event.venue || event.destination,
        meta: event.month,
        subtitle: event.month,
        description: event.shortDescription,
      })),
    [eventsData],
  );
  const popularLocationPlaces = useMemo(
    () =>
      (Array.isArray(placesData) ? placesData : [])
        .map((place) => ({
          ...place,
          id: place._id || place.serialNumber || place.placeName,
          title: place.placeName,
          image: place.mainImage,
          location: place.address || place.destination,
          lat: place.latitude,
          lng: place.longitude,
          meta: place.rating,
          category: place.category || place.placeType,
          region: place.destination,
          description: place.shortDescription || place.sections?.[0]?.content,
        }))
        .sort((a, b) => {
          const engagementDiff = getEngagementScore(b) - getEngagementScore(a);
          if (engagementDiff !== 0) return engagementDiff;
          const aRating = Number.parseFloat(a.rating) || 0;
          const bRating = Number.parseFloat(b.rating) || 0;
          return bRating - aRating;
        }),
    [placesData],
  );
  const popularLocationRestaurants = useMemo(
    () =>
      (Array.isArray(restaurantsData) ? restaurantsData : [])
        .map((restaurant) => {
          const title =
            restaurant.restaurantName ||
            restaurant.businessName ||
            restaurant.restaurantTitle;
          const rating = restaurant.rating || restaurant.ratings;

          return {
            ...restaurant,
            id:
              restaurant._id ||
              restaurant.restaurantId ||
              restaurant.businessId ||
              restaurant.serialNumber ||
              title,
            title,
            image: restaurant.mainImage || restaurant.images || restaurant.logo,
            location: restaurant.address || restaurant.destination,
            meta: rating,
            category: restaurant.category || restaurant.restaurantType,
            region: restaurant.destination,
            description:
              restaurant.shortDescription ||
              restaurant.about ||
              restaurant.sections?.[0]?.content,
          };
        }),
    [restaurantsData],
  );
  const isAnnualEventsExpanded = expandedCategories.includes("annualevents");
  const displayedPopularLocationEvents = isAnnualEventsExpanded
    ? popularLocationEvents
    : popularLocationEvents.slice(0, 5);
  const showAnnualEventsToggle = popularLocationEvents.length > 5;
  const isPopularPlacesExpanded = expandedCategories.includes(PLACES_CATEGORY);
  const displayedPopularLocationPlaces = isPopularPlacesExpanded
    ? popularLocationPlaces
    : popularLocationPlaces.slice(0, 5);
  const showPopularPlacesToggle = popularLocationPlaces.length > 5;
  const isPopularRestaurantsExpanded =
    expandedCategories.includes(RESTAURANTS_CATEGORY);
  const displayedPopularLocationRestaurants = isPopularRestaurantsExpanded
    ? popularLocationRestaurants
    : popularLocationRestaurants.slice(0, 5);
  const showPopularRestaurantsToggle = popularLocationRestaurants.length > 5;
  const isNewsExpanded = expandedCategories.includes(NEWS_CATEGORY);
  const displayedPopularLocationNews = isNewsExpanded
    ? popularLocationNews
    : popularLocationNews.slice(0, 5);
  const showNewsToggle = popularLocationNews.length > 5;
  const isBlogsExpanded = expandedCategories.includes(BLOGS_CATEGORY);
  const displayedPopularLocationBlogs = isBlogsExpanded
    ? popularLocationBlogs
    : popularLocationBlogs.slice(0, 5);
  const showBlogsToggle = popularLocationBlogs.length > 5;

  const countOptions = [
    { label: "1 - 5", value: "1-5" },
    { label: "5 - 10", value: "5-10" },
    { label: "10 - 25", value: "10-25" },
    { label: "25+", value: "25+" },
  ];

  const typeOrder = [
    "coworking",
    "hostel",
    "workation",
    "privateStay",
    "coliving",
    "meetingRoom",
    "cafe",
  ];

  const expandedCategoriesStorageKey = useMemo(() => {
    const countryKey = (formData?.country || "").toLowerCase();
    const locationKey = (formData?.location || "").toLowerCase();

    if (!countryKey || !locationKey) return null;
    return `ai-verticals-expanded-categories:${countryKey}:${locationKey}`;
  }, [formData?.country, formData?.location]);

  const listingPageStateStorageKey = useMemo(() => {
    const countryKey = (formData?.country || "").toLowerCase();
    const locationKey = (formData?.location || "").toLowerCase();

    if (!countryKey || !locationKey) return null;
    return getAiVerticalsPageStateKey(countryKey, locationKey);
  }, [formData?.country, formData?.location]);

  const hasRestoredPageStateRef = React.useRef(false);
  const hasAutoStartedVerticalsListGuideRef = React.useRef(false);
  const sectionRefs = React.useRef({});
  const getDiscoverySectionKey = React.useCallback((categoryValue) => {
    const viewport = window.innerWidth >= 1024 ? "desktop" : "mobile";
    return `${categoryValue}-${viewport}`;
  }, []);

  const getDiscoverySectionRef = React.useCallback(
    (categoryValue) => {
      return sectionRefs.current[getDiscoverySectionKey(categoryValue)];
    },
    [getDiscoverySectionKey],
  );

  const getScrollContainer = () =>
    typeof document === "undefined"
      ? null
      : document.getElementById(AI_SCROLL_CONTAINER_ID);

  const handleShowMoreClick = (type) => {
    setExpandedCategories((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );
  };

  useEffect(() => {
    if (!expandedCategoriesStorageKey) {
      setExpandedCategories([]);
      return;
    }

    const savedState = window.sessionStorage.getItem(
      expandedCategoriesStorageKey,
    );

    if (!savedState) {
      setExpandedCategories([]);
      return;
    }

    try {
      const parsedState = JSON.parse(savedState);
      setExpandedCategories(Array.isArray(parsedState) ? parsedState : []);
    } catch {
      setExpandedCategories([]);
    }
  }, [expandedCategoriesStorageKey]);

  useEffect(() => {
    if (!expandedCategoriesStorageKey) return;

    window.sessionStorage.setItem(
      expandedCategoriesStorageKey,
      JSON.stringify(expandedCategories),
    );
  }, [expandedCategories, expandedCategoriesStorageKey]);

  const { data: listingsData, isPending: isLisitingLoading } = useQuery({
    queryKey: ["globallistings", formData?.country, formData?.location, userId],
    queryFn: async () => {
      const { country, location } = formData || {};

      const response = await axios.get(
        `company/companiesn?country=${country}&state=${location}&userId=${userId || ""}`,
      );

      return Array.isArray(response.data) ? response.data : [];
    },
    enabled: !!formData?.country && !!formData?.location,
    refetchOnMount: "always",
  });

  const categoryOptions = useMemo(() => {
    if (isLisitingLoading) {
      return [];
    }

    const visibleDestinationHighlightFilters =
      DESTINATION_HIGHLIGHT_FILTERS.filter((option) => {
        if (option.value === ANNUAL_EVENTS_CATEGORY) {
          return popularLocationEvents.length > 0;
        }

        if (option.value === PLACES_CATEGORY) {
          return popularLocationPlaces.length > 0;
        }

        if (option.value === RESTAURANTS_CATEGORY) {
          return popularLocationRestaurants.length > 0;
        }

        if (option.value === NEWS_CATEGORY) {
          return popularLocationNews.length > 0;
        }

        if (option.value === BLOGS_CATEGORY) {
          return popularLocationBlogs.length > 0;
        }

        return true;
      });

    if (!listingsData || listingsData.length === 0) {
      return [
        { label: "All Listing", value: ALL_LISTINGS_CATEGORY },
        ...visibleDestinationHighlightFilters,
        { label: "Value Adds", value: VALUE_ADDED_SERVICES_CATEGORY },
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

    const options = uniqueTypes
      .map((type) => ({ label: labelMap[type] || type, value: type }))
      .sort((a, b) => typeOrder.indexOf(a.value) - typeOrder.indexOf(b.value));

    const optionsWithoutValueAdds = options.filter(
      (option) => option.value !== VALUE_ADDED_SERVICES_CATEGORY,
    );

    return [
      { label: "All Listing", value: ALL_LISTINGS_CATEGORY },
      ...optionsWithoutValueAdds,
      ...visibleDestinationHighlightFilters,
      { label: "Value Adds", value: VALUE_ADDED_SERVICES_CATEGORY },
    ];
  }, [
    isLisitingLoading,
    listingsData,
    popularLocationBlogs.length,
    popularLocationEvents.length,
    popularLocationNews.length,
    popularLocationRestaurants.length,
    popularLocationPlaces.length,
  ]);

  // Desktop keeps the placeholders up until the heading has finished typing.
  const showDesktopSkeleton = isLisitingLoading || !isHeadingSequenceComplete;

  const groupedListings = useMemo(
    () =>
      listingsData?.reduce((acc, item) => {
        if (item.companyType === "privatestay") return acc;
        if (!acc[item.companyType]) acc[item.companyType] = [];
        acc[item.companyType].push(item);
        return acc;
      }, {}),
    [listingsData],
  );

  const typeLabels = {
    coworking: "Co-Working Spaces",
    coliving: "Co-Living Spaces",
    hostel: "Hostels",
    privatestay: "Private Stays",
    meetingroom: "Meeting Rooms",
    cafe: "Cafes",
    default: (type) => `${type[0].toUpperCase() + type.slice(1)} Spaces`,
  };

  useEffect(() => {
    if (
      !listingPageStateStorageKey ||
      isLisitingLoading ||
      !isHeadingSequenceComplete
    ) {
      return;
    }

    if (hasRestoredPageStateRef.current) return;

    const savedState = window.sessionStorage.getItem(
      listingPageStateStorageKey,
    );
    if (!savedState) return;

    try {
      const parsedState = JSON.parse(savedState);
      const scrollContainer = getScrollContainer();
      const targetCategory = parsedState?.category;
      const targetSection = targetCategory
        ? sectionRefs.current[targetCategory]
        : null;

      const restorePageState = () => {
        if (targetSection) {
          targetSection.scrollIntoView({ block: "start", behavior: "auto" });
        }

        if (
          scrollContainer &&
          typeof parsedState?.scrollTop === "number" &&
          parsedState.scrollTop >= 0
        ) {
          scrollContainer.scrollTo({
            top: parsedState.scrollTop,
            behavior: "auto",
          });
        }
      };

      window.requestAnimationFrame(restorePageState);
      window.setTimeout(restorePageState, 150);
      window.setTimeout(restorePageState, 500);
      window.setTimeout(restorePageState, 700);

      hasRestoredPageStateRef.current = true;
      window.sessionStorage.removeItem(listingPageStateStorageKey);
    } catch {
      window.sessionStorage.removeItem(listingPageStateStorageKey);
    }
  }, [
    getScrollContainer,
    isHeadingSequenceComplete,
    isLisitingLoading,
    listingPageStateStorageKey,
  ]);

  const toggleFavorite = (id) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((fav) => fav !== id) : [...prev, id],
    );
  };

  const saveListingPageState = (category) => {
    const scrollContainer = getScrollContainer();

    if (listingPageStateStorageKey) {
      window.sessionStorage.setItem(
        listingPageStateStorageKey,
        JSON.stringify({
          category,
          scrollTop: scrollContainer?.scrollTop ?? 0,
        }),
      );
    }
  };

  const handleListingNavigation = (item) => {
    saveListingPageState(item.companyType || "");

    navigate(`/listings/${encodeURIComponent(item.companyName)}`, {
      state: {
        breadcrumbLoading: true,
        companyId: item.companyId,
        businessId: item.businessId,
        type: item.companyType,
        sourceView: "list",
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

  const [showMobileSearch, setShowMobileSearch] = useState(false);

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
        setPersistedSearchBarBadges(parsedBadges.filter(Boolean));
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

    const breadcrumbFilters = location.state?.breadcrumbFilters;

    const normalizeValue = (value) =>
      typeof value === "string" ? value.trim().toLowerCase() : value;

    const country = normalizeValue(breadcrumbFilters?.country || queryCountry);
    const loc = normalizeValue(breadcrumbFilters?.location || queryLocation);
    const continent = normalizeValue(
      breadcrumbFilters?.continent || queryContinent,
    );
    const resolvedContinent =
      continent ||
      normalizeValue(
        locations.find((item) => normalizeValue(item.country) === country)
          ?.continent,
      );

    if (!country || !loc) return;

    if (
      country === normalizeValue(formData.country) &&
      loc === normalizeValue(formData.location) &&
      (!resolvedContinent ||
        resolvedContinent === normalizeValue(formData.continent))
    ) {
      return;
    }

    const nextFormValues = {
      ...formData,
      country: country || "",
      location: loc || "",
      continent: resolvedContinent || formData.continent || "",
    };

    dispatch(setFormValues(nextFormValues));
  }, [dispatch, formData, location.state, location.search, locations]);

  const { mutate: locationData, isPending: isLocation } = useMutation({
    mutationFn: async (data) => {
      dispatch(setFormValues(data));
      setShowMobileSearch(false);
      navigate(`/verticals?country=${data.country}&location=${data.location}`);
    },
    onSuccess: () => {
      console.log("success");
    },
    onError: () => {
      console.log("error");
    },
  });

  const handleCategoryClick = (categoryValue) => {
    const formData = getValues();

    if (!formData.country || !formData.location) {
      alert("Please select Country and Location first.");
      return;
    }

    if (categoryValue === ALL_LISTINGS_CATEGORY) {
      dispatch(setFormValues({ ...formData, category: "" }));

      navigate(
        `/verticals?country=${formData.country}&location=${formData.location}`,
        {
          state: {
            country: formData.country,
            location: formData.location,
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
      getDiscoverySectionRef(categoryValue)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      return;
    }

    const normalizedCategoryValue = categoryValue;

    dispatch(setFormValues({ ...formData, category: normalizedCategoryValue }));

    const state = {
      ...formData,
      category: normalizedCategoryValue,
    };

    navigate(
      `/listings-list?country=${formData.country}&location=${formData.location}&category=${state.category}`,
      {
        state: {
          country: formData.country,
          location: formData.location,
          category: normalizedCategoryValue,
          skipHeadingIntro: true,
          searchBarBadges,
        },
      },
    );
  };

  const handleHighlightCardClick = (item, type) => {
    const sectionKeyByType = {
      event: ANNUAL_EVENTS_CATEGORY,
      place: PLACES_CATEGORY,
      restaurant: RESTAURANTS_CATEGORY,
      news: NEWS_CATEGORY,
      blog: BLOGS_CATEGORY,
    };
    const sectionKey = sectionKeyByType[type];

    if (sectionKey) {
      saveListingPageState(getDiscoverySectionKey(sectionKey));
    }

    if (type === "event" || type === "place" || type === "restaurant") {
      const detailTypeByType = {
        event: "events",
        place: "places",
        restaurant: "restaurants",
      };
      const detailType = detailTypeByType[type];

      navigate(`/${detailType}/${item.id}`, {
        state: {
          item,
          selectedStateLabel: selectedLocationLabel,
          returnTo: {
            pathname: "/verticals",
            search: location.search,
          },
          stickyBreadcrumbs: [
            {
              label: selectedLocationLabel || "Destination",
              path: `${location.pathname}${location.search}`,
            },
            { label: item.title },
          ],
        },
      });
      return;
    }

    navigate(
      {
        pathname: type === "news" ? "/news/news-details" : "/blog/blog-details",
        search: location.search,
      },
      {
        state: {
          content: item,
          selectedStateLabel: selectedLocationLabel,
          sourceSearch: location.search,
        },
      },
    );
  };

  const handleValueAddedServiceClick = (service) => {
    if (!service.path) return;

    saveListingPageState(getDiscoverySectionKey(VALUE_ADDED_SERVICES_CATEGORY));

    const params = new URLSearchParams(location.search);
    navigate({
      pathname: service.path,
      search: params.toString() ? `?${params.toString()}` : "",
    });
  };

  const getValueAddedServiceLabel = (service) => {
    const locationLabel = (selectedLocationLabel || "LOCATION").toUpperCase();
    const valueAddedServiceLabelMap = {
      "ANY VISA SUPPORT": `${locationLabel} VISA`,
      "Activation Support": `${locationLabel} ACTIVATION`,
      "NEW COMPANY SUPPORT": `${locationLabel} COMPANY SETUP`,
      "ANY CONSULTATION SUPPORT": `${locationLabel} CONSULTATION`,
      "APPLY FOR JOB": `${locationLabel} JOBS`,
    };

    if (valueAddedServiceLabelMap[service?.label]) {
      return valueAddedServiceLabelMap[service.label];
    }

    if (!service.usesSelectedLocation) return service.label;
    return service.label.replace("LOCATION", locationLabel);
  };

  const getValueAddedServiceCardLines = (serviceLabel) => {
    if (!serviceLabel) return [];

    const [firstWord, ...remainingWords] = serviceLabel
      .split(" ")
      .filter(Boolean);

    if (!firstWord || remainingWords.length === 0) {
      return [serviceLabel];
    }

    return [firstWord, remainingWords.join(" ")];
  };
  const prioritizedCompanies = ["BIZ Nest", "MeWo"];
  const sortedListings = [...(listingsData || [])].sort((a, b) => {
    const aIsPriority = prioritizedCompanies.includes(a.companyName);
    const bIsPriority = prioritizedCompanies.includes(b.companyName);

    if (aIsPriority && !bIsPriority) return -1;
    if (!aIsPriority && bIsPriority) return 1;

    const aRating = Number(a.ratings || 0);
    const bRating = Number(b.ratings || 0);

    return bRating - aRating;
  });

  // Handle map navigation with validation
  const handleShowMap = () => {
    destroyActiveGuide();

    console.log("Show map clicked", {
      country: formData?.country,
      location: formData?.location,
    });

    if (!formData?.country || !formData?.location) {
      alert("Please select a country and location first");
      return;
    }

    const mapParams = new URLSearchParams(location.search);
    mapParams.set("country", formData.country);
    mapParams.set("state", formData.location);
    mapParams.delete("location");
    mapParams.set("view", "map");
    const mapUrl = `/verticals?${mapParams.toString()}`;
    console.log("Navigating to:", mapUrl);
    navigate(mapUrl, {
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
    });
  };

  useEffect(() => {
    if (!isHeadingSequenceComplete) return;

    const params = new URLSearchParams(location.search);
    const highlight = params.get("highlight");
    if (!highlight) return;

    window.requestAnimationFrame(() => {
      getDiscoverySectionRef(highlight)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }, [getDiscoverySectionRef, isHeadingSequenceComplete, location.search]);

  const startVerticalsListGuide = React.useCallback(() => {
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
        selector: '[data-tour="verticals-breadcrumb"]',
        popover: {
          title: "Breadcrumb navigation",
          description:
            "Use this path to go back or review the selected destination filters.",
          side: "bottom",
          align: "start",
        },
      },
      {
        selector: '[data-tour="verticals-category-strip"]',
        popover: {
          title: "Filter by category",
          description:
            "Use this strip to filter listings by coworking, coliving, hostels, meetings, cafes, events, places, news, blogs, and value adds.",
          side: "bottom",
          align: "center",
        },
      },
      {
        selector: '[data-tour="verticals-popular-coworking"]',
        popover: {
          title: "Popular coworking spaces",
          description:
            "Browse the top coworking options curated for the selected destination.",
          side: "bottom",
          align: "start",
        },
      },
      {
        selector: '[data-tour="verticals-first-view-more"]',
        popover: {
          title: "View more listings",
          description:
            "Open more results from this section when the first set of cards is not enough.",
          side: "left",
          align: "center",
        },
      },
      {
        selector: '[data-tour="verticals-map-view-link"]',
        popover: {
          title: "Switch to Map View",
          description:
            "Use Map View to explore the same destination results geographically.",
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
      guideSeenKey: VERTICALS_LIST_GUIDE_SEEN_KEY,
    });

    guide?.drive();
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      ARE_GUIDES_TEMPORARILY_DISABLED ||
      !isHeadingSequenceComplete ||
      isLisitingLoading ||
      hasAutoStartedVerticalsListGuideRef.current ||
      window.localStorage.getItem(VERTICALS_LIST_GUIDE_SEEN_KEY) === "1"
    ) {
      return undefined;
    }

    hasAutoStartedVerticalsListGuideRef.current = true;

    const guideDelay = window.setTimeout(() => {
      startVerticalsListGuide();
    }, 700);

    return () => {
      window.clearTimeout(guideDelay);
    };
  }, [isHeadingSequenceComplete, isLisitingLoading, startVerticalsListGuide]);

  return (
    <>
      <Seo fallbackPath={seoFallbackPath} image="/images/homepage.jpeg" />

      {/* ==================== DESKTOP VIEW (lg and above) ==================== */}
      <div className="hidden lg:flex flex-col gap-6">
        <div className="min-w-[75%] max-w-[80rem] lg:max-w-none mx-0 lg:mx-auto px-1 sm:px-6 lg:px-0 w-full">
          <AiSelectedBadgesSearchBar
            badges={searchBarBadges}
            stateLabel={selectedLocationLabel}
            onBack={handleBackNavigation}
            onClear={handleSearchBarClear}
            tourId="verticals-breadcrumb"
            heading={
              <div className="mt-0 mb-5 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <p className="flex items-center gap-2 text-sm font-medium leading-snug text-black/85 lg:text-[0.9rem] font-play">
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
                  onClick={startVerticalsListGuide}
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
                  data-tour="verticals-category-strip"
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
                        <CategoryShortcutButton
                          key={cat.value}
                          label={cat.label}
                          iconSrc={iconSrc}
                          onClick={() => handleCategoryClick(cat.value)}
                          contentClassName="h-10 w-full flex flex-col gap-0 items-center"
                          buttonClassName={`${
                            showDesktopSkeleton ? "hidden" : "flex"
                          } text-black px-1 py-2 hover:text-black transition items-center justify-center w-full`}
                          iconBoxClassName="h-10 w-full shrink-0"
                          imageClassName="h-full w-full object-contain"
                          labelClassName={`text-tiny border-b-2 pb-1 pt-1 ${
                            isActive
                              ? "border-primary-blue text-primary-blue"
                              : "border-transparent text-black"
                          }`}
                        />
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
              <div className="font-semibold text-md">
                <div className="custom-scrollbar-hide">
                  {showDesktopSkeleton ? (
                    <>
                      <div className="border-t border-gray-300 mt-0 mb-6" />
                      <ListingCardsSkeleton className="grid grid-cols-5 gap-5" />
                    </>
                  ) : groupedListings &&
                    Object.keys(groupedListings).length > 0 ? (
                    <>
                      <div className="border-t border-gray-300 mt-0 mb-6" />
                      {Object.entries(groupedListings)
                        .sort(([typeA], [typeB]) => {
                          const typeOrder = [
                            "coworking",
                            "coliving",
                            "hostel",
                            "workation",
                            "privatestay",
                            "meetingroom",
                            "cafe",
                          ];
                          const indexA = typeOrder.indexOf(typeA);
                          const indexB = typeOrder.indexOf(typeB);
                          return (
                            (indexA === -1 ? 999 : indexA) -
                            (indexB === -1 ? 999 : indexB)
                          );
                        })
                        .map(([type, items], index) => {
                          const prioritizedCompanies = ["BIZ Nest", "MeWo"];
                          const sortedItems = [...items].sort((a, b) => {
                            const aPriorityIndex = prioritizedCompanies.indexOf(
                              a.companyName,
                            );
                            const bPriorityIndex = prioritizedCompanies.indexOf(
                              b.companyName,
                            );
                            if (
                              aPriorityIndex !== -1 &&
                              bPriorityIndex !== -1
                            ) {
                              return aPriorityIndex - bPriorityIndex;
                            }
                            if (aPriorityIndex !== -1) return -1;
                            if (bPriorityIndex !== -1) return 1;
                            // Verified businesses (badge status already
                            // factors in expiry — see
                            // computeEffectiveVerification in the Nomads
                            // backend) come ahead of unverified ones within
                            // this vertical's section, same as the single-
                            // vertical listings page.
                            const aVerified = Number(Boolean(a.isVerified));
                            const bVerified = Number(Boolean(b.isVerified));
                            if (aVerified !== bVerified) return bVerified - aVerified;
                            const aRating = Number(a.ratings || 0);
                            const bRating = Number(b.ratings || 0);
                            return bRating - aRating;
                          });

                          const displayItems = expandedCategories.includes(type)
                            ? sortedItems
                            : sortedItems.slice(0, 5);
                          const showViewMore = sortedItems.length > 5;
                          const sectionTitle = `Popular ${typeLabels[type] || typeLabels.default(type)} in ${selectedLocationLabel}`;

                          return (
                            <div
                              key={type}
                              data-tour={
                                type === "coworking"
                                  ? "verticals-popular-coworking"
                                  : undefined
                              }
                              ref={(element) => {
                                if (element) {
                                  sectionRefs.current[type] = element;
                                  return;
                                }

                                delete sectionRefs.current[type];
                              }}
                              className={`col-span-full ${
                                index > 0
                                  ? "border-t border-gray-300 mt-6 pt-6"
                                  : ""
                              } mb-6`}
                            >
                              <h2 className="text-subtitle font-semibold mb-5 text-secondary-dark">
                                <Link
                                  to={buildCategoryPath({ ...items[0], category: type })}
                                  className="text-inherit hover:underline"
                                >
                                  {sectionTitle}
                                </Link>
                              </h2>
                              <RevealGrid
                                items={displayItems}
                                getKey={(item) => item._id}
                                className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 md:gap-5"
                                renderItem={(item) => (
                                  <ListingCard
                                    item={item}
                                    showVertical={false}
                                    handleNavigation={() =>
                                      handleListingNavigation(item)
                                    }
                                  />
                                )}
                              />
                              {showViewMore && (
                                <div className="mt-0 text-right">
                                  <button
                                    onClick={() => handleShowMoreClick(type)}
                                    data-tour={
                                      type === "coworking"
                                        ? "verticals-first-view-more"
                                        : undefined
                                    }
                                    className="relative inline-block pb-1 text-primary-blue text-sm font-semibold transition-all cursor-pointer duration-300 group bg-transparent border-none"
                                  >
                                    <span className="absolute left-0 bottom-0 top-6 w-0 h-[2px] bg-primary-blue transition-all duration-300 group-hover:w-full"></span>
                                    {expandedCategories.includes(type)
                                      ? "View less ←"
                                      : "View more →"}
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      <AiDestinationHighlightSection
                        title={`Popular Annual Events in ${selectedLocationLabel}`}
                        items={displayedPopularLocationEvents}
                        kind="event"
                        onCardClick={(item) =>
                          handleHighlightCardClick(item, "event")
                        }
                        onViewMore={
                          showAnnualEventsToggle
                            ? () => handleShowMoreClick("annualevents")
                            : undefined
                        }
                        viewMoreLabel={
                          isAnnualEventsExpanded
                            ? "View less \u2190"
                            : "View more \u2192"
                        }
                        sectionRef={(element) => {
                          sectionRefs.current["annualevents-desktop"] = element;
                        }}
                      />
                      <AiDestinationHighlightSection
                        title={`Popular Places to visit in ${selectedLocationLabel}`}
                        items={displayedPopularLocationPlaces}
                        kind="place"
                        onCardClick={(item) =>
                          handleHighlightCardClick(item, "place")
                        }
                        onViewMore={
                          showPopularPlacesToggle
                            ? () => handleShowMoreClick(PLACES_CATEGORY)
                            : undefined
                        }
                        viewMoreLabel={
                          isPopularPlacesExpanded
                            ? "View less \u2190"
                            : "View more \u2192"
                        }
                        sectionRef={(element) => {
                          sectionRefs.current[`${PLACES_CATEGORY}-desktop`] =
                            element;
                        }}
                      />
                      <AiDestinationHighlightSection
                        title={`Popular Restaurants in ${selectedLocationLabel}`}
                        items={displayedPopularLocationRestaurants}
                        kind="restaurant"
                        onCardClick={(item) =>
                          handleHighlightCardClick(item, "restaurant")
                        }
                        onViewMore={
                          showPopularRestaurantsToggle
                            ? () => handleShowMoreClick(RESTAURANTS_CATEGORY)
                            : undefined
                        }
                        viewMoreLabel={
                          isPopularRestaurantsExpanded
                            ? "View less \u2190"
                            : "View more \u2192"
                        }
                        sectionRef={(element) => {
                          sectionRefs.current["restaurants-desktop"] = element;
                        }}
                      />
                      <AiDestinationHighlightSection
                        title={`Latest ${selectedLocationLabel} News`}
                        items={displayedPopularLocationNews}
                        kind="news"
                        onCardClick={(item) =>
                          handleHighlightCardClick(item, "news")
                        }
                        onViewMore={
                          showNewsToggle
                            ? () => handleShowMoreClick(NEWS_CATEGORY)
                            : undefined
                        }
                        viewMoreLabel={
                          isNewsExpanded
                            ? "View less \u2190"
                            : "View more \u2192"
                        }
                        sectionRef={(element) => {
                          sectionRefs.current["news-desktop"] = element;
                        }}
                      />
                      <AiDestinationHighlightSection
                        title={`Latest ${selectedLocationLabel} Blogs`}
                        items={displayedPopularLocationBlogs}
                        kind="blog"
                        onCardClick={(item) =>
                          handleHighlightCardClick(item, "blog")
                        }
                        onViewMore={
                          showBlogsToggle
                            ? () => handleShowMoreClick(BLOGS_CATEGORY)
                            : undefined
                        }
                        viewMoreLabel={
                          isBlogsExpanded
                            ? "View less \u2190"
                            : "View more \u2192"
                        }
                        sectionRef={(element) => {
                          sectionRefs.current["blogs-desktop"] = element;
                        }}
                      />
                      <div
                        ref={(element) => {
                          sectionRefs.current["valueaddedservices-desktop"] =
                            element;
                        }}
                        className="col-span-full border-t border-gray-300 mt-6 pt-6 mb-6 scroll-mt-24"
                      >
                        <h2 className="text-subtitle font-semibold mb-5 text-secondary-dark">
                          Value-Added Services in {selectedLocationLabel}
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                          {visibleValueAddedServiceItems.map((service) => {
                            const isDisabled = !service.path;

                            const serviceLabel =
                              getValueAddedServiceLabel(service);

                            return (
                              <button
                                key={serviceLabel}
                                type="button"
                                onClick={() =>
                                  handleValueAddedServiceClick(service)
                                }
                                disabled={isDisabled}
                                className={`relative overflow-hidden rounded-3xl min-h-[132px] aspect-square flex items-end justify-center text-center transition-transform ${
                                  isDisabled
                                    ? "cursor-not-allowed opacity-80"
                                    : "hover:scale-[1.02]"
                                }`}
                                style={{
                                  backgroundImage: `linear-gradient(to top, rgba(0, 0, 0, 0.72), rgba(0, 0, 0, 0.2)), url(${service.imageUrl})`,
                                  backgroundSize: "cover",
                                  backgroundPosition: "center",
                                }}
                              >
                                {service.badge && (
                                  <span className="absolute right-2 top-2 z-10 rounded-full border border-red-400 bg-red-200 px-1.5 py-0.5 text-[9px] font-semibold leading-none normal-case text-black shadow-sm">
                                    {service.badge}
                                  </span>
                                )}
                                <div className="flex w-full flex-col items-center justify-end pb-2">
                                  {getValueAddedServiceCardLines(
                                    serviceLabel,
                                  ).map((line) => (
                                    <span
                                      key={`${serviceLabel}-${line}`}
                                      className="text-base font-normal uppercase text-white !leading-[1rem] tracking-wide pb-2"
                                    >
                                      {line}
                                    </span>
                                  ))}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                        {showValueAddedServicesToggle && (
                          <div className="mt-0 text-right">
                            <button
                              onClick={() =>
                                setIsValueAddedServicesExpanded(
                                  (prevState) => !prevState,
                                )
                              }
                              className="relative inline-block pb-1 text-primary-blue text-sm font-semibold transition-all cursor-pointer duration-300 group bg-transparent border-none"
                            >
                              <span className="absolute left-0 bottom-0 top-6 w-0 h-[2px] bg-primary-blue transition-all duration-300 group-hover:w-full"></span>
                              {isValueAddedServicesExpanded
                                ? "View less ←"
                                : "View more →"}
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="col-span-full text-center text-sm text-gray-500 border border-dotted rounded-lg p-4">
                      No listings found.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </Container>
        </div>
      </div>

      {/* ==================== MOBILE/TABLET VIEW (below lg) ==================== */}
      <div className="lg:hidden flex flex-col gap-2 max-sm:gap-0">
        <div className="flex flex-col gap-4 justify-center items-center w-full lg:mt-0 max-sm:gap-2">
          <div className="w-full lg:min-w-[82%] max-w-[80rem] lg:max-w-none mx-0 md:mx-auto px-2 sm:px-6 lg:px-0">
            <p className="mb-4 mt-2 flex items-center gap-2 text-sm font-medium leading-snug text-black/85 lg:hidden font-play">
              {!isSecondHeadingPhase && (
                <span
                  className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-black border-b-transparent"
                  aria-hidden="true"
                />
              )}
              {typedHeading}
            </p>
            <div className="lg:hidden w-full flex flex-col gap-4 mb-4">
              <div
                data-tour="verticals-breadcrumb"
                className="mx-auto flex min-h-[46px] w-[92%] items-center rounded-full border bg-white px-3 py-2 shadow-[0_5px_14px_rgba(0,0,0,0.12)] max-sm:w-full max-sm:px-2"
              >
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
                    aria-label="Clear search and go back"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 text-black/70 transition-colors hover:bg-black/5 hover:text-black"
                  >
                    <HiOutlineX size={20} />
                  </button>
                  <IoSearch size={26} className="text-black/90" />
                </div>
              </div>
            </div>

            <div
              data-tour="verticals-category-strip"
              className="lg:hidden flex justify-start overflow-x-auto snap-x snap-mandatory custom-scrollbar-hide gap-1 pb-4"
            >
              {isLisitingLoading ? (
                <CategoryShortcutSkeletons
                  itemClassName="flex-shrink-0 snap-start px-2 py-2 flex items-center justify-center w-[28%] sm:w-[20%] md:w-[15%] min-w-[5rem] md:min-w-[5.75rem]"
                  iconBoxClassName="h-10 w-full"
                  labelClassName="w-12"
                />
              ) : (
                categoryOptions.map((cat) => {
                  const iconSrc = getCategoryShortcutIconSrc(cat.value, true);
                  const isActive = activeCategoryValue === cat.value;
                  return (
                    <CategoryShortcutButton
                      key={cat.value}
                      label={cat.label}
                      iconSrc={iconSrc}
                      onClick={() => handleCategoryClick(cat.value)}
                      buttonClassName="flex-shrink-0 snap-start text-black px-2 py-2 hover:text-black transition flex items-center justify-center w-[28%] sm:w-[20%] md:w-[15%] min-w-[5rem] md:min-w-[5.75rem]"
                      contentClassName="flex min-h-[3.5rem] w-full flex-col items-center justify-start gap-1 max-sm:h-10 max-sm:min-h-0"
                      iconBoxClassName="h-10 w-full max-sm:shrink-0"
                      imageClassName="h-full w-[90%] object-contain mx-auto"
                      labelClassName={`text-[10px] font-medium whitespace-nowrap border-b-2 ${
                        isActive
                          ? "border-primary-blue text-primary-blue"
                          : "border-transparent text-black"
                      }`}
                    />
                  );
                })
              )}
            </div>
          </div>

          <AnimatePresence>
            {showMobileSearch && (
              <motion.div
                exit={{ y: "-100%" }}
                transition={{ duration: 0.3 }}
                className="fixed bottom-0 left-0 right-0 bg-white shadow-2xl overflow-auto z-50 p-4 rounded-t-3xl lg:hidden h-[100dvh]"
              >
                <div className="flex justify-between items-center mb-10">
                  <div>&nbsp;</div>
                  <h3 className="text-xl font-semibold">Search</h3>
                  <button
                    onClick={() => setShowMobileSearch(false)}
                    className="text-gray-500 text-xl"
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
            )}
          </AnimatePresence>
        </div>

        <Container padding={false} className="max-sm:px-2 lg:!max-w-none">
          <div className="mt-6 mb-6 border-t border-gray-300 sm:hidden" />
          <div className="">
            <div className="font-semibold text-md">
              <div className="custom-scrollbar-hide">
                {isLisitingLoading ? (
                  <ListingCardsSkeleton
                    className="flex gap-4 overflow-hidden md:gap-5 max-sm:gap-3"
                    itemClassName="w-[calc(68%-0.5rem)] flex-shrink-0 sm:w-[calc(55%-0.5rem)] md:w-[calc(33.33%-1rem)]"
                  />
                ) : groupedListings &&
                  Object.keys(groupedListings).length > 0 ? (
                  <>
                    {Object.entries(groupedListings)
                      .sort(([typeA], [typeB]) => {
                        const typeOrder = [
                          "coworking",
                          "hostel",
                          "workation",
                          "privatestay",
                          "coliving",
                          "meetingroom",
                          "cafe",
                        ];
                        const indexA = typeOrder.indexOf(typeA);
                        const indexB = typeOrder.indexOf(typeB);
                        return (
                          (indexA === -1 ? 999 : indexA) -
                          (indexB === -1 ? 999 : indexB)
                        );
                      })
                      .map(([type, items]) => {
                        const prioritizedCompanies = ["BIZ Nest", "MeWo"];
                        const sortedItems = [...items].sort((a, b) => {
                          const aPriorityIndex = prioritizedCompanies.indexOf(
                            a.companyName,
                          );
                          const bPriorityIndex = prioritizedCompanies.indexOf(
                            b.companyName,
                          );
                          if (aPriorityIndex !== -1 && bPriorityIndex !== -1) {
                            return aPriorityIndex - bPriorityIndex;
                          }
                          if (aPriorityIndex !== -1) return -1;
                          if (bPriorityIndex !== -1) return 1;
                          // Verified businesses come ahead of unverified
                          // ones within this vertical's section, same as
                          // the single-vertical listings page.
                          const aVerified = Number(Boolean(a.isVerified));
                          const bVerified = Number(Boolean(b.isVerified));
                          if (aVerified !== bVerified) return bVerified - aVerified;
                          const aRating = Number(a.ratings || 0);
                          const bRating = Number(b.ratings || 0);
                          return bRating - aRating;
                        });

                        const displayItems = sortedItems;
                        const hasMore = displayItems.length > 5;
                        const itemsToShow = hasMore
                          ? displayItems.slice(0, 5)
                          : displayItems;

                        const sectionTitle = `Popular ${typeLabels[type] || typeLabels.default(type)} in ${selectedLocationLabel}`;

                        return (
                          <HorizontalScrollWrapper
                            key={type}
                            title={
                              <Link
                                to={buildCategoryPath({ ...items[0], category: type })}
                                className="text-inherit hover:underline"
                              >
                                {sectionTitle}
                              </Link>
                            }
                          >
                            {itemsToShow.map((item) => (
                              <div
                                key={item._id}
                                className="w-[calc(68%-0.5rem)] sm:w-[calc(55%-0.5rem)] md:w-[calc(33.33%-1rem)] lg:w-[calc(20%-1.5rem)] flex-shrink-0 snap-start"
                              >
                                <ListingCard
                                  item={item}
                                  showVertical={false}
                                  handleNavigation={() =>
                                    handleListingNavigation(item)
                                  }
                                />
                              </div>
                            ))}
                            {hasMore && (
                              <div className="w-[calc(68%-0.5rem)] sm:w-[calc(55%-0.5rem)] md:w-[calc(33.33%-1rem)] lg:w-[calc(20%-1.5rem)] flex-shrink-0 snap-start">
                                <button
                                  onClick={() => handleCategoryClick(type)}
                                  className="w-full aspect-square border-2 border-gray-100 rounded-3xl flex flex-col items-center justify-center gap-3 hover:border-primary-blue hover:shadow-md transition-all bg-gray-50/30 group md:justify-start md:pt-12"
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
                      })}
                    <AiDestinationHighlightSection
                      mobile
                      title={`Popular Annual Events in ${selectedLocationLabel}`}
                      items={displayedPopularLocationEvents}
                      kind="event"
                      onCardClick={(item) =>
                        handleHighlightCardClick(item, "event")
                      }
                      onViewMore={
                        showAnnualEventsToggle
                          ? () => handleShowMoreClick("annualevents")
                          : undefined
                      }
                      viewMoreLabel={
                        isAnnualEventsExpanded
                          ? "View less \u2190"
                          : "View more \u2192"
                      }
                      sectionRef={(element) => {
                        sectionRefs.current["annualevents-mobile"] = element;
                      }}
                    />
                    <AiDestinationHighlightSection
                      mobile
                      title={`Popular Places to visit in ${selectedLocationLabel}`}
                      items={displayedPopularLocationPlaces}
                      kind="place"
                      onCardClick={(item) =>
                        handleHighlightCardClick(item, "place")
                      }
                      onViewMore={
                        showPopularPlacesToggle
                          ? () => handleShowMoreClick(PLACES_CATEGORY)
                          : undefined
                      }
                      viewMoreLabel={
                        isPopularPlacesExpanded
                          ? "View less \u2190"
                          : "View more \u2192"
                      }
                      sectionRef={(element) => {
                        sectionRefs.current[`${PLACES_CATEGORY}-mobile`] =
                          element;
                      }}
                    />
                    <AiDestinationHighlightSection
                      mobile
                      title={`Popular Restaurants in ${selectedLocationLabel}`}
                      items={displayedPopularLocationRestaurants}
                      kind="restaurant"
                      onCardClick={(item) =>
                        handleHighlightCardClick(item, "restaurant")
                      }
                      onViewMore={
                        showPopularRestaurantsToggle
                          ? () => handleShowMoreClick(RESTAURANTS_CATEGORY)
                          : undefined
                      }
                      viewMoreLabel={
                        isPopularRestaurantsExpanded
                          ? "View less \u2190"
                          : "View more \u2192"
                      }
                      sectionRef={(element) => {
                        sectionRefs.current["restaurants-mobile"] = element;
                      }}
                    />
                    <AiDestinationHighlightSection
                      mobile
                      title={`Latest ${selectedLocationLabel} News`}
                      items={displayedPopularLocationNews}
                      kind="news"
                      onCardClick={(item) =>
                        handleHighlightCardClick(item, "news")
                      }
                      onViewMore={
                        showNewsToggle
                          ? () => handleShowMoreClick(NEWS_CATEGORY)
                          : undefined
                      }
                      viewMoreLabel={
                        isNewsExpanded ? "View less \u2190" : "View more \u2192"
                      }
                      sectionRef={(element) => {
                        sectionRefs.current["news-mobile"] = element;
                      }}
                    />
                    <AiDestinationHighlightSection
                      mobile
                      title={`Latest ${selectedLocationLabel} Blogs`}
                      items={displayedPopularLocationBlogs}
                      kind="blog"
                      onCardClick={(item) =>
                        handleHighlightCardClick(item, "blog")
                      }
                      onViewMore={
                        showBlogsToggle
                          ? () => handleShowMoreClick(BLOGS_CATEGORY)
                          : undefined
                      }
                      viewMoreLabel={
                        isBlogsExpanded
                          ? "View less \u2190"
                          : "View more \u2192"
                      }
                      sectionRef={(element) => {
                        sectionRefs.current["blogs-mobile"] = element;
                      }}
                    />
                    <div
                      ref={(element) => {
                        sectionRefs.current["valueaddedservices-mobile"] =
                          element;
                      }}
                      className="mb-6 scroll-mt-24 max-sm:mb-4"
                    >
                      <h2 className="text-sm sm:text-base md:text-subtitle text-secondary-dark font-semibold leading-tight mb-4 max-sm:mb-2">
                        Value-Added Services in {selectedLocationLabel}
                      </h2>
                      <div className="flex md:hidden flex-nowrap overflow-x-auto snap-x snap-mandatory gap-4 pb-2 custom-scrollbar-hide max-sm:gap-3 max-sm:pb-1">
                        {mobileValueAddedServiceItems.map((service) => {
                          const isDisabled = !service.path;

                          const serviceLabel =
                            getValueAddedServiceLabel(service);

                          return (
                            <button
                              key={serviceLabel}
                              type="button"
                              onClick={() =>
                                handleValueAddedServiceClick(service)
                              }
                              disabled={isDisabled}
                              className={`relative overflow-hidden w-[calc(85%-0.5rem)] flex-shrink-0 snap-start rounded-3xl px-3 py-5 text-center min-h-[112px] aspect-square flex items-end justify-center transition-transform ${
                                isDisabled
                                  ? "cursor-not-allowed opacity-80"
                                  : "hover:scale-[1.02]"
                              }`}
                              style={{
                                backgroundImage: `linear-gradient(to top, rgba(0, 0, 0, 0.72), rgba(0, 0, 0, 0.2)), url(${service.imageUrl})`,
                                backgroundSize: "cover",
                                backgroundPosition: "center",
                              }}
                            >
                              {service.badge && (
                                <span className="absolute right-2 top-2 z-10 rounded-full border border-red-400 bg-red-200 px-1.5 py-0.5 text-[8px] font-semibold leading-none normal-case text-black shadow-sm">
                                  {service.badge}
                                </span>
                              )}
                              <div className="flex w-full flex-col items-center justify-end pb-1">
                                {getValueAddedServiceCardLines(
                                  serviceLabel,
                                ).map((line) => (
                                  <span
                                    key={`${serviceLabel}-${line}`}
                                    className="text-base font-normal uppercase text-white !leading-[1rem] tracking-wide"
                                  >
                                    {line}
                                  </span>
                                ))}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <div className="hidden md:grid grid-cols-3 gap-4">
                        {valueAddedServiceItems.map((service) => {
                          const isDisabled = !service.path;
                          const serviceLabel =
                            getValueAddedServiceLabel(service);

                          return (
                            <button
                              key={serviceLabel}
                              type="button"
                              onClick={() =>
                                handleValueAddedServiceClick(service)
                              }
                              disabled={isDisabled}
                              className={`relative overflow-hidden rounded-3xl px-3 py-5 text-center min-h-[112px] aspect-square flex items-end justify-center transition-transform ${
                                isDisabled
                                  ? "cursor-not-allowed opacity-80"
                                  : "hover:scale-[1.02]"
                              }`}
                              style={{
                                backgroundImage: `linear-gradient(to top, rgba(0, 0, 0, 0.72), rgba(0, 0, 0, 0.2)), url(${service.imageUrl})`,
                                backgroundSize: "cover",
                                backgroundPosition: "center",
                              }}
                            >
                              {service.badge && (
                                <span className="absolute right-2 top-2 z-10 rounded-full border border-red-400 bg-red-200 px-1.5 py-0.5 text-[8px] font-semibold leading-none normal-case text-black shadow-sm">
                                  {service.badge}
                                </span>
                              )}
                              <div className="flex w-full flex-col items-center justify-end">
                                {getValueAddedServiceCardLines(
                                  serviceLabel,
                                ).map((line) => (
                                  <span
                                    key={`${serviceLabel}-${line}`}
                                    className="text-base font-normal uppercase text-white !leading-[1rem] tracking-wide"
                                  >
                                    {line}
                                  </span>
                                ))}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      {showValueAddedServicesToggle && (
                        <div className="hidden md:block mt-0 text-right">
                          <button
                            onClick={() =>
                              setIsValueAddedServicesExpanded(
                                (prevState) => !prevState,
                              )
                            }
                            className="relative inline-block pb-1 text-primary-blue text-sm font-semibold transition-all cursor-pointer duration-300 group bg-transparent border-none"
                          >
                            <span className="absolute left-0 bottom-0 top-6 w-0 h-[2px] bg-primary-blue transition-all duration-300 group-hover:w-full"></span>
                            {isValueAddedServicesExpanded
                              ? "View less ←"
                              : "View more →"}
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="col-span-full text-center text-sm text-gray-500 border border-dotted rounded-lg p-4">
                    No listings found.
                  </div>
                )}
              </div>
            </div>
          </div>
        </Container>
      </div>

      {/* SHOW MAP BUTTON - MOBILE ONLY */}
      <div className="lg:hidden fixed bottom-8 left-1/2 -translate-x-1/2 z-[1000]">
        <button
          type="button"
          onClick={handleShowMap}
          className="bg-[#222222] text-white px-5 py-3 rounded-full flex items-center gap-2 shadow-xl hover:scale-105 transition-transform active:scale-95"
        >
          <span className="text-sm font-semibold tracking-wide">Show map</span>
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
            <path d="M31.25 3.75a2.29 2.29 0 0 0-1.01-1.44A2.29 2.29 0 0 0 28.5 2L21 3.67l-10-2L2.5 3.56A2.29 2.29 0 0 0 .7 5.8v21.95a2.28 2.28 0 0 0 1.06 1.94A2.29 2.29 0 0 0 3.5 30L11 28.33l10 2 8.49-1.89a2.29 2.29 0 0 0 1.8-2.24V4.25a2.3 2.3 0 0 0-.06-.5zM12.5 25.98l-1.51-.3L9.5 26H9.5V4.66l1.51-.33 1.49.3v21.34zm10 1.36-1.51.33-1.49-.3V6.02l1.51.3L22.5 6h.01v21.34z"></path>
          </svg>
        </button>
      </div>
    </>
  );
};

export default AiGlobalListingsList;
