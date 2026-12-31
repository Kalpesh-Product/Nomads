import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Select, MenuItem } from "@mui/material";
import { Helmet } from "@dr.pogodin/react-helmet";
import useAuth from "../hooks/useAuth";
import useNomadLoginState from "../hooks/useNomadLoginState";
import { goalFilterMap } from "../constants/aiGoalFilters";
import { api } from "../utils/axios";
import { persistSelectedDestination } from "../utils/selectedDestinationSession";
import AlgorithmLayers from "../components/AlgorithmLayers";
import FactorLinks from "../components/FactorLinks";
import SupportVisual from "../components/SupportVisual";
import "./AiHome.css";

const GOAL_SLUGS = {
  "World Ranking": "worldranking",
  "Work From Anywhere": "workfromanywhere",
  "Increase Your Savings": "increaseyoursavings",
  "Advance Your Career": "advanceyourcareer",
  "Find Your Community": "findyourcommunity",
};

const HERO_FIELDS = [
  {
    key: "goal",
    id: "f-goal",
    label: "Select nomad lifestyle preference",
    options: [
      "World Ranking",
      "Work From Anywhere",
      "Increase Your Savings",
      "Advance Your Career",
      "Find Your Community",
    ],
  },
  {
    key: "region",
    id: "f-region",
    label: "Where do you want to go",
    options: [
      "World",
      "Asia",
      "Europe",
      "Africa",
      "North America",
      "South America",
      "Oceania",
    ],
  },
  {
    key: "attr",
    id: "f-attr",
    label: "Select your direct goal",
    options: goalFilterMap["Work From Anywhere"],
  },
];

const TRENDING_TINTS = ["#0a84c6", "#0b1a35", "#127a8a", "#1f5fa8", "#0d4f6e"];

const getTrendingImageUrl = (item) => {
  const directImage = item?.imageUrl;

  if (typeof directImage === "string" && directImage.trim()) {
    return directImage;
  }
  if (Array.isArray(directImage) && directImage.length) {
    const firstImage = directImage[0];
    return typeof firstImage === "string" ? firstImage : firstImage?.url || "";
  }

  for (const key of ["imageUrls", "images"]) {
    const images = Array.isArray(item?.[key]) ? item[key] : [];
    if (images.length) {
      const firstImage = images[0];
      return typeof firstImage === "string"
        ? firstImage
        : firstImage?.url || firstImage?.imageUrl || "";
    }
  }

  return "";
};

const GOAL_CARDS = [
  {
    title: "World Ranking",
    ariaLabel: "World Ranking – no login required",
    image: "/images/home/goal-world-ranking.jpg",
    slug: "worldranking",
    description:
      "Best nomad destinations based on the world index which includes 50+ global factors.",
  },
  {
    title: "Work From Anywhere",
    ariaLabel: "Work From Anywhere",
    image: "/images/home/goal-work-from-anywhere.jpg",
    slug: "workfromanywhere",
    gated: true,
    description:
      "Custom suggestions to help you discover and work from the best nomad destinations.",
  },
  {
    title: "Increase Your Savings",
    ariaLabel: "Increase Your Savings",
    image: "/images/home/goal-increase-your-savings.jpg",
    slug: "increaseyoursavings",
    gated: true,
    description:
      "Tailored nomad destination suggestions to help you increase your savings as a nomad.",
  },
  {
    title: "Advance Your Career",
    ariaLabel: "Advance Your Career",
    image: "/images/home/goal-advance-your-career.jpg",
    slug: "advanceyourcareer",
    gated: true,
    description:
      "Discover the most suitable nomad destinations to advance your career.",
  },
  {
    title: "Find Your Community",
    ariaLabel: "Find Your Community",
    image: "/images/home/goal-find-your-community.jpg",
    slug: "findyourcommunity",
    gated: true,
    description:
      "Like minded individuals & communities as per your preferences in nomad destinations.",
  },
  {
    title: "Classic Search",
    ariaLabel: "Classic Search – no login required",
    image: "/images/home/goal-classic-search.jpg",
    path: "/manual-search",
    description:
      "Self search & find ideal nomad destinations as per your preference like old times.",
  },
];

const CHECK_INDICATOR = (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="#0a9fe0"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" fill="#0a9fe0" stroke="none" />
    <path d="M8 12.5l2.5 2.5 5-5.5" stroke="#fff" />
  </svg>
);

const INTELLIGENCE_FACTORS = [
  {
    name: "Affordability",
    highlighted: false,
    icon: (
      <svg
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <ellipse cx="12" cy="6" rx="7" ry="3" />
        <path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" />
      </svg>
    ),
  },
  {
    name: "Safety",
    highlighted: true,
    icon: (
      <svg
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
        <path d="M8.5 12l2.5 2.5 4.5-5" />
      </svg>
    ),
  },
  {
    name: "Visa & stay",
    highlighted: false,
    icon: (
      <svg
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <circle cx="12" cy="10" r="3.2" />
        <path d="M9 16h6" />
      </svg>
    ),
  },
  {
    name: "Workspaces",
    highlighted: true,
    icon: (
      <svg
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="5" y="5" width="14" height="10" rx="1.5" />
        <path d="M3 19h18" />
      </svg>
    ),
  },
  {
    name: "Community",
    highlighted: false,
    icon: (
      <svg
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="9" cy="8" r="3" />
        <circle cx="17" cy="9" r="2.4" />
        <path d="M3 19c0-3.3 2.7-5 6-5s6 1.7 6 5M15 14.5c3 0 6 1.3 6 4.5" />
      </svg>
    ),
  },
  {
    name: "Healthcare",
    highlighted: false,
    icon: (
      <svg
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="4" y="6" width="16" height="14" rx="3" />
        <path d="M9 6V4h6v2M12 10v6M9 13h6" />
      </svg>
    ),
  },
  {
    name: "Business",
    highlighted: false,
    icon: (
      <svg
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 20v-6M10 20V9M15 20V12M20 20V5" />
      </svg>
    ),
  },
  {
    name: "Environment",
    highlighted: true,
    icon: (
      <svg
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 19c0-8 6-14 15-14 0 9-6 15-14 15M5 19l8-8" />
      </svg>
    ),
  },
];

const CURATED_EXAMPLES = [
  { city: "Lisbon", image: "/images/home/intelligence-lisbon.jpg" },
  { city: "Chiang Mai", image: "/images/home/intelligence-chiang-mai.jpg" },
  { city: "Dubai", image: "/images/home/intelligence-dubai.jpg" },
];

// Keep these the same as the selected factors on the left card.
const CURATED_TAGS = [
  {
    label: "Safety",
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
        <path d="M8.5 12l2.5 2.5 4.5-5" />
      </svg>
    ),
  },
  {
    label: "Workspaces",
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="5" y="5" width="14" height="10" rx="1.5" />
        <path d="M3 19h18" />
      </svg>
    ),
  },
  {
    label: "Environment",
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 19c0-8 6-14 15-14 0 9-6 15-14 15M5 19l8-8" />
      </svg>
    ),
  },
];



const JOURNEY_STEPS = [
  {
    title: "Discover",
    text: "Explore places that inspire you.",
    small: true,
    icon: (
      <svg
        width="30"
        height="30"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="6.5" />
        <path d="M20 20l-4.2-4.2" />
      </svg>
    ),
  },
  {
    title: "Personalise",
    text: "Find places that fit your priorities.",
    small: true,
    icon: (
      <svg
        width="30"
        height="30"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
        <circle cx="16" cy="7" r="2" />
        <circle cx="10" cy="17" r="2" />
      </svg>
    ),
  },
  {
    title: "Plan",
    text: "Turn your next move into a plan.",
    small: false,
    icon: (
      <svg
        width="30"
        height="30"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M4 10h16M8 3v4M16 3v4M8 14h2M12 14h2M16 14h0" />
      </svg>
    ),
  },
  {
    title: "Live & Thrive",
    text: "Make the most of every destination.",
    small: false,
    icon: (
      <svg
        width="30"
        height="30"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 19c0-8 6-14 15-14 0 9-6 15-14 15M5 19l8-8" />
      </svg>
    ),
  },
];

const SUPPORT_CARDS = [
  {
    title: "Visa",
    text: "Find the right visa options.",
    to: "/visa-support",
    image: "/images/home/support-visa.jpg",
    column: "left",
    icon: (
      <svg
        width="40"
        height="40"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <circle cx="12" cy="10" r="3.2" />
        <path d="M9 16h6" />
      </svg>
    ),
  },
  {
    title: "Activation",
    text: "Get set up in a new destination.",
    to: "/overall-activation-support",
    image: "/images/home/support-activation.jpg",
    column: "left",
    icon: (
      <svg
        width="40"
        height="40"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 11l8-7 8 7v9H4z" />
        <path d="M10 20v-5h4v5" />
      </svg>
    ),
  },
  {
    title: "Company setup",
    text: "Build your business globally.",
    to: "/new-company-setup",
    image: "/images/home/support-company-setup.jpg",
    column: "left",
    icon: (
      <svg
        width="40"
        height="40"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3l9 5-9 5-9-5z" />
        <path d="M3 13l9 5 9-5" />
      </svg>
    ),
  },
  {
    title: "Consultations",
    text: "Get expert guidance for your journey.",
    to: "/consultation",
    image: "/images/home/support-consultations.jpg",
    column: "right",
    icon: (
      <svg
        width="40"
        height="40"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="8" cy="10" r="3" />
        <path d="M2.5 20c0-3 2.5-5 5.5-5s5.5 2 5.5 5" />
        <rect x="13" y="3" width="8" height="6" rx="2" />
        <path d="M15 9l-1 2" />
      </svg>
    ),
  },
  {
    title: "Workation",
    text: "Work, travel and recharge.",
    to: "/workation",
    image: "/images/home/support-workation.jpg",
    column: "right",
    icon: (
      <svg
        width="40"
        height="40"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="5" y="5" width="14" height="10" rx="1.5" />
        <path d="M3 19h18" />
      </svg>
    ),
  },
  {
    title: "Jobs",
    text: "Explore location-independent opportunities.",
    comingSoon: true,
    image: "/images/home/support-jobs.jpg",
    column: "right",
    icon: (
      <svg
        width="40"
        height="40"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0a9fe0"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="7" width="18" height="13" rx="2" />
        <path d="M9 7V5h6v2M3 13h18" />
      </svg>
    ),
  },
];

const SUPPORT_ARROW = (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="#0a9fe0"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

const HERO_FORM_STORAGE_KEY = "wonoHomeActivationForm";
const EMPTY_HERO_FORM = { goal: "", region: "", attr: "" };

// Brings back the last curated choices, e.g. after Back from the results.
const readSavedHeroForm = () => {
  try {
    const saved = JSON.parse(
      window.sessionStorage.getItem(HERO_FORM_STORAGE_KEY),
    );
    const isValid = HERO_FIELDS.every(({ key, options }) =>
      (key === "attr"
        ? goalFilterMap[saved?.goal] || options
        : options
      ).includes(saved?.[key]),
    );
    if (!isValid) return EMPTY_HERO_FORM;
    return { goal: saved.goal, region: saved.region, attr: saved.attr };
  } catch {
    return EMPTY_HERO_FORM;
  }
};

const saveHeroForm = (values) => {
  try {
    window.sessionStorage.setItem(
      HERO_FORM_STORAGE_KEY,
      JSON.stringify(values),
    );
  } catch {
    // Storage can be blocked; the search still works without it.
  }
};

const getCardsPerView = (width) => {
  if (width <= 640) return 1;
  if (width <= 960) return 2;
  return 3;
};

const ArrowUpRightIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

const AiHome = () => {
  const navigate = useNavigate();
  const { auth } = useAuth();
  const hasNomadLoginState = useNomadLoginState();
  const isLoggedIn = Boolean(auth?.user) || hasNomadLoginState;

  const [formValues, setFormValues] = useState(readSavedHeroForm);
  const [page, setPage] = useState(0);
  const intelligenceGridRef = useRef(null);
  const [paused, setPaused] = useState(false);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);
  const [isCarouselFocused, setIsCarouselFocused] = useState(false);
  const [cardsPerView, setCardsPerView] = useState(() =>
    getCardsPerView(window.innerWidth),
  );
  const homeRef = useRef(null);
  const [trendingDestinations, setTrendingDestinations] = useState([]);
  const [isTrendingLoading, setIsTrendingLoading] = useState(true);
  const [trendingError, setTrendingError] = useState(false);

  const totalDestinations = trendingDestinations.length || 30;
  const totalPages = Math.ceil(totalDestinations / cardsPerView);
  const trendingUnavailable = isTrendingLoading || !trendingDestinations.length;

  useEffect(() => {
    const home = homeRef.current;
    if (!home) return undefined;

    // The page's own width, so an open sidebar is accounted for.
    const update = () => setCardsPerView(getCardsPerView(home.clientWidth));
    const observer = new ResizeObserver(update);
    observer.observe(home);
    update();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();

    const fetchTrendingDestinations = async () => {
      try {
        const response = await api.post(
          "/state-wise-weight-v2",
          {
            selectionType: "World Ranking",
            continent: "World",
            attribute: "bestForNomads",
            visaRequirement: "show all",
            passportCountry: "India",
          },
          { signal: controller.signal },
        );

        const items = Array.isArray(response?.data?.data)
          ? response.data.data
          : [];
        const topDestinations = items
          .filter((item) => item && item.isActive !== false)
          .slice(0, 30)
          .map((item, index) => ({
            id: item._id || `${item.state}-${item.country}-${index}`,
            rank: index + 1,
            routeCity: (item.state || "").toLowerCase(),
            routeCountry: (item.country || "").toLowerCase(),
            continent: (item.continent || "World").toLowerCase(),
            name: item.title || item.state || `Destination ${index + 1}`,
            country: item.country || "World Ranking",
            image: getTrendingImageUrl(item),
            bg: TRENDING_TINTS[index % TRENDING_TINTS.length],
          }));

        if (isMounted) {
          setTrendingDestinations(topDestinations);
          setPage(0);
        }
      } catch (error) {
        if (isMounted && !controller.signal.aborted) {
          setTrendingError(true);
          console.warn(
            "Unable to load trending destinations.",
            error?.response?.data?.message || error,
          );
        }
      } finally {
        if (isMounted && !controller.signal.aborted) setIsTrendingLoading(false);
      }
    };

    fetchTrendingDestinations();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    setPage((currentPage) => Math.min(currentPage, totalPages - 1));
  }, [totalPages]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    if (reducedMotion.matches) return undefined;

    const timer = window.setInterval(() => {
      if (!trendingUnavailable && !paused && !isCarouselPaused && !isCarouselFocused) {
        setPage((currentPage) => (currentPage + 1) % totalPages);
      }
    }, 4000);

    return () => window.clearInterval(timer);
  }, [paused, isCarouselPaused, isCarouselFocused, totalPages, trendingUnavailable]);

  const goToHosts = () => {
    if (window.location.hostname.includes("localhost")) {
      window.location.href = "http://host.localhost:5173";
      return;
    }
    window.location.href = "https://host.wono.co";
  };

  const handleFieldChange = (key) => (event) => {
    const { value } = event.target;
    setFormValues((currentValues) => ({
      ...currentValues,
      [key]: value,
      ...(key === "goal" ? { attr: "" } : {}),
    }));
  };

  const handleCurate = () => {
    if (!formValues.goal || !formValues.region || !formValues.attr) return;
    saveHeroForm(formValues);
    const selectedGoal = formValues.goal;
    const goalSlug = GOAL_SLUGS[selectedGoal] || "workfromanywhere";
    const mappedAttribute = formValues.attr;
    const validGoalOption =
      mappedAttribute && goalFilterMap[selectedGoal]?.includes(mappedAttribute)
        ? mappedAttribute
        : "";
    const continent = formValues.region;
    const pathParts = [`/search/${goalSlug}/results`];

    if (continent || validGoalOption) {
      pathParts.push(encodeURIComponent(continent || "World"));
    }
    if (validGoalOption) {
      pathParts.push(encodeURIComponent(validGoalOption));
    }

    const targetPath = pathParts.join("/");
    const targetState = {
      selectedGoal,
      selectedFilters: {
        continent: continent || "World",
        goalOption: validGoalOption,
      },
    };

    if (!isLoggedIn && selectedGoal !== "World Ranking") {
      navigate(`/login/${goalSlug}`, {
        state: {
          ...targetState,
          redirectTo: targetPath,
          loginContext: {
            title: selectedGoal,
            description:
              "Login to explore your nomad lifestyle and discover where you should live, work, and save more.",
          },
        },
      });
      return;
    }

    navigate(targetPath, { state: targetState });
  };

  const handleGoalClick = (goal, event) => {
    if (!goal.gated || isLoggedIn) return;

    event.preventDefault();
    const targetPath = `/search/${goal.slug}/results`;
    navigate(`/login/${goal.slug}`, {
      state: {
        redirectTo: targetPath,
        selectedGoal: goal.title,
        loginContext: {
          title: goal.title,
          description: goal.description,
        },
      },
    });
  };

  // Each dropdown unlocks once every dropdown before it has a value.
  const isHeroFieldLocked = (index) =>
    HERO_FIELDS.slice(0, index).some(({ key }) => !formValues[key]);

  const needsLoginToCurate =
    !isLoggedIn && Boolean(formValues.goal) && formValues.goal !== "World Ranking";

  const goToPage = (direction) => {
    setPage((currentPage) => {
      return (currentPage + direction + totalPages) % totalPages;
    });
  };

  const rangeStart = page * cardsPerView + 1;
  const rangeEnd = Math.min(
    rangeStart + cardsPerView - 1,
    totalDestinations,
  );
  const rangeLabel =
    rangeStart >= rangeEnd
      ? `${rangeEnd} of ${totalDestinations}`
      : `${rangeStart}–${rangeEnd} of ${totalDestinations}`;

  const leftSupportCards = SUPPORT_CARDS.filter(
    (card) => card.column === "left",
  );
  const rightSupportCards = SUPPORT_CARDS.filter(
    (card) => card.column === "right",
  );

  const renderSupportCard = (card) => {
    const content = (
      <>
        <span className="wh-support-icon" aria-hidden="true">
          {card.icon}
        </span>
        <span className="wh-support-divider" aria-hidden="true" />
        <span className="wh-support-copy">
          <span className="pw wh-support-card-title">
            {card.title}
            {card.comingSoon && (
              <span className="wh-support-badge">Coming soon</span>
            )}
          </span>
          <span className="pw wh-support-card-text">{card.text}</span>
        </span>
        <img src={card.image} alt="" className="wh-support-thumb" loading="lazy" />
        <span className="wh-support-arrow" aria-hidden="true">
          {SUPPORT_ARROW}
        </span>
      </>
    );

    return card.comingSoon ? (
      <div key={card.title} className="wh-support-card is-coming-soon">
        {content}
      </div>
    ) : (
      <Link key={card.title} to={card.to} className="wh-support-card">
        {content}
      </Link>
    );
  };

  return (
    <>
      <Helmet>
        <title>
          WONO | Digital Nomad Platform, Community & Work From Anywhere
        </title>
        <meta
          name="description"
          content="Discover WONO, a global platform for digital nomads. Explore places to work and stay, remote opportunities, nomad communities and resources designed to help you work from anywhere."
        />
        <meta
          property="og:title"
          content="WONO | Digital Nomad Platform, Community & Work From Anywhere"
        />
        <meta
          property="og:description"
          content="Discover WONO, a global platform for digital nomads. Explore places to work and stay, remote opportunities, nomad communities and resources designed to help you work from anywhere."
        />
        <meta property="og:image" content="https://wono.co/images/homepage.jpeg" />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://wono.co/" />
        <link rel="canonical" href="https://wono.co/" />
      </Helmet>

      <div className="wono-home" data-per-view={cardsPerView} ref={homeRef}>
        <main>
          <section className="wh-hero">
            <div className="wh-section wh-hero-inner">
              <div className="wh-hero-copy">
                <div className="pw wh-eyebrow">WONO — WORLD OF NOMADS</div>
                <h1>
                  Choose your goals, and we’ll help you
                  <br className="wh-hero-break" /> design your ideal nomad
                  lifestyle.
                </h1>
                <p>
                  Curated destinations based on your selection of budget,
                  safety, startup ecosystem, healthcare and more.
                </p>
              </div>

              <div className="wh-activation">
                <h2>Nomad lifestyle activation</h2>

                <div className="wh-fields">
                  {HERO_FIELDS.map((field, index) => (
                    <div
                      key={field.key}
                      className={`wh-field${
                        formValues[field.key] ? " has-value" : ""
                      }`}
                    >
                      <label htmlFor={field.id}>{field.label}</label>
                      <Select
                        variant="standard"
                        displayEmpty
                        fullWidth
                        className="wh-select"
                        inputProps={{ "aria-label": field.label }}
                        renderValue={(value) => value || field.label}
                        MenuProps={{
                          PaperProps: {
                            sx: {
                              mt: 1,
                              borderRadius: "16px",
                              border: "1px solid #e3e8ee",
                              boxShadow: "0 12px 36px rgba(11,26,53,0.14)",
                              maxHeight: 320,
                              maxWidth: "calc(100vw - 32px)",
                            },
                          },
                          MenuListProps: {
                            sx: {
                              p: 1,
                              "& .MuiMenuItem-root": {
                                fontFamily: "Poppins, sans-serif",
                                fontSize: "15px",
                                color: "#0b1a35",
                                minHeight: 44,
                                px: 1.5,
                                py: 1,
                                borderRadius: "10px",
                                whiteSpace: "normal",
                                overflowWrap: "anywhere",
                                "&:hover, &.Mui-focusVisible": { backgroundColor: "#eef8fe" },
                                "&.Mui-selected": {
                                  backgroundColor: "#e6f4fb",
                                  fontWeight: 600,
                                  "&:hover": { backgroundColor: "#d9effb" },
                                },
                              },
                            },
                          },
                        }}
                        id={field.id}
                        value={formValues[field.key]}
                        disabled={isHeroFieldLocked(index)}
                        onChange={handleFieldChange(field.key)}
                        aria-label={field.label}
                      >
                        {(field.key === "attr"
                          ? goalFilterMap[formValues.goal] || field.options
                          : field.options).map((option) => (
                          <MenuItem key={option} value={option}>
                            {option}
                          </MenuItem>
                        ))}
                      </Select>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  className="wh-curate-btn"
                  onClick={handleCurate}
                  aria-describedby={
                    needsLoginToCurate ? "curate-login-hint" : undefined
                  }
                  disabled={!formValues.goal || !formValues.region || !formValues.attr}
                >
                  <span>Curate my Nomad Destinations →</span>
                </button>
                {needsLoginToCurate && (
                  <p id="curate-login-hint" className="wh-curate-hint">
                    You’ll be asked to log in to see these results.
                  </p>
                )}
              </div>
            </div>
          </section>

          <section className="wh-trending">
            <div className="wh-section wh-trending-inner">
              <div className="wh-trending-head">
                <div className="wh-trending-title">
                  TOP 30 TRENDING GLOBAL NOMAD DESTINATIONS
                </div>
                <div className="wh-carousel-controls">
                  <span className="wh-range-label">
                    {trendingUnavailable ? "" : rangeLabel}
                  </span>
                  <button
                    type="button"
                    aria-label={
                      isCarouselPaused
                        ? "Play destinations autoplay"
                        : "Pause destinations autoplay"
                    }
                    aria-pressed={isCarouselPaused}
                    disabled={trendingUnavailable}
                    onClick={() => setIsCarouselPaused((value) => !value)}
                  >
                    {isCarouselPaused ? (
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    ) : (
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <path d="M8 5v14M16 5v14" />
                      </svg>
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label="Previous destinations"
                    disabled={trendingUnavailable}
                    onClick={() => goToPage(-1)}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M15 6l-6 6 6 6" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    aria-label="Next destinations"
                    disabled={trendingUnavailable}
                    onClick={() => goToPage(1)}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </button>
                </div>
              </div>

              {trendingUnavailable && (
                <p role="status" className="wh-trending-status">
                  {isTrendingLoading
                    ? "Loading trending destinations…"
                    : trendingError
                      ? "Trending destinations are temporarily unavailable."
                      : "No trending destinations available."}
                </p>
              )}
              <div
                className="wh-carousel"
                aria-busy={isTrendingLoading}
                onMouseEnter={() => setPaused(true)}
                onMouseLeave={() => setPaused(false)}
                onFocus={() => setIsCarouselFocused(true)}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) {
                    setIsCarouselFocused(false);
                  }
                }}
              >
                <div
                  className="wh-track"
                  style={{
                    transform: `translateX(calc(-${page} * (100% + 20px)))`,
                  }}
                >
                  {isTrendingLoading
                    ? Array.from({ length: cardsPerView }, (_, index) => (
                        <div
                          key={index}
                          className="wh-banner wh-example-skeleton wh-trending-skeleton"
                          aria-hidden="true"
                        />
                      ))
                    : trendingDestinations.map((banner, index) => (
                        <Link
                          key={banner.id}
                          tabIndex={
                            index >= page * cardsPerView &&
                            index < (page + 1) * cardsPerView
                              ? 0
                              : -1
                          }
                          aria-hidden={
                            index < page * cardsPerView ||
                            index >= (page + 1) * cardsPerView
                          }
                          to={`/verticals?${new URLSearchParams({
                            country: banner.routeCountry,
                            state: banner.routeCity,
                            goal: "World Ranking",
                            continent: "World",
                            goalOption: "Best for Nomads",
                          }).toString()}`}
                          state={{
                            returnTo: { pathname: "/", search: "" },
                            selectedStateLabel: banner.name,
                            selectedGoal: "World Ranking",
                            breadcrumbFilters: {
                              continent: banner.continent,
                              country: banner.routeCountry,
                              location: banner.routeCity,
                            },
                            selectedFilters: {
                              continent: "World",
                              goalOption: "Best for Nomads",
                            },
                            searchBarBadges: [
                              "World Ranking",
                              "World",
                              "Best for Nomads",
                              banner.name,
                            ],
                          }}
                          onClick={(event) => {
                            if (
                              event.button !== 0 ||
                              event.metaKey ||
                              event.ctrlKey ||
                              event.shiftKey ||
                              event.altKey
                            )
                              return;
                            persistSelectedDestination({
                              continent: banner.continent,
                              country: banner.routeCountry,
                              city: banner.routeCity,
                              title: banner.name,
                            });
                          }}
                          id={`destination-${banner.rank}`}
                          aria-label={`Rank ${banner.rank} destination, ${banner.name}, open listing`}
                          className="wh-banner"
                          style={{ backgroundColor: banner.bg }}
                        >
                          {banner.image ? (
                            <img
                              src={banner.image}
                              alt=""
                              loading="lazy"
                              className="wh-banner-image"
                              onError={(event) => {
                                event.currentTarget.style.display = "none";
                              }}
                            />
                          ) : null}
                          <span className="wh-banner-rank">#{banner.rank}</span>
                          <span className="wh-banner-copy">
                            <span className="wh-banner-name">{banner.name}</span>
                            <span className="wh-banner-sub">
                              {banner.country}
                            </span>
                          </span>
                        </Link>
                      ))}
                </div>
              </div>
            </div>
          </section>

          <section className="wh-section wh-goals-section">
            <h2 className="wh-section-title">What do you want to achieve?</h2>
            <div className="wh-goals-grid">
              {GOAL_CARDS.map((goal) => {
                const targetPath = goal.path || `/search/${goal.slug}/results`;
                const linkState = goal.slug
                  ? { selectedGoal: goal.title }
                  : undefined;

                return (
                  <Link
                    key={goal.title}
                    to={targetPath}
                    state={linkState}
                    aria-label={goal.ariaLabel}
                    className="wh-goal-card"
                    onClick={(event) => handleGoalClick(goal, event)}
                  >
                    <img src={goal.image} alt="" loading="lazy" />
                    <span className="wh-goal-arrow" aria-hidden="true">
                      <ArrowUpRightIcon />
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="wh-intelligence">
            <div className="wh-section wh-intelligence-inner">
              <div className="wh-intelligence-eyebrow">
                <svg
                  width="32"
                  height="32"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#0a9fe0"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="9" y="3" width="6" height="6" rx="1" transform="rotate(45 12 6)" />
                  <circle cx="4" cy="12" r="2" />
                  <circle cx="20" cy="12" r="2" />
                  <circle cx="12" cy="20" r="2" />
                  <path d="M6 12h3M15 12h3M12 9v9" />
                </svg>
                <span>
                  WoNo <span className="wh-highlight">Intelligence</span>
                </span>
              </div>
              <h2 className="wh-intelligence-title">
                Your priorities. Intelligently matched.
              </h2>
              <p className="wh-intelligence-sub">
                From hundreds of frequently refreshed attributes to curated
                destinations.
              </p>

              <div className="wh-intelligence-grid" ref={intelligenceGridRef}>
                <FactorLinks containerRef={intelligenceGridRef} />
                <div className="wh-intel-card wh-intel-factors">
                  <h3 className="pw wh-intel-card-title">What matters to you?</h3>
                  <div className="pw wh-intel-card-kicker">
                    Hundreds of attributes · Frequently updated
                  </div>
                  <div className="wh-factor-grid">
                    {INTELLIGENCE_FACTORS.map((factor) => (
                      <div
                        key={factor.name}
                        className={`wh-factor-chip${
                          factor.highlighted ? " is-highlighted" : ""
                        }`}
                      >
                        {factor.icon}
                        <span className="wh-factor-name">{factor.name}</span>
                        {factor.highlighted ? CHECK_INDICATOR : null}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="wh-intel-center">
                  <h3 className="pw wh-intel-center-title">
                    Hundreds of algorithms
                  </h3>
                  <div className="pw wh-intel-center-sub">
                    Analyse · Compare · Curate
                  </div>
                  <AlgorithmLayers className="wh-algo-svg" />
                </div>

                <div className="wh-intel-card wh-intel-shortlist">
                  <div className="wh-intel-shortlist-head">
                    <h3 className="pw wh-intel-card-title">
                      Your curated shortlist
                    </h3>
                    <span className="wh-intel-head-divider" aria-hidden="true" />
                    <span className="pw wh-intel-example-label">
                      Example results
                    </span>
                  </div>

                  <div className="wh-example-grid">
                    {CURATED_EXAMPLES.map((example) => (
                      <div key={example.city} className="wh-example-card">
                        <img src={example.image} alt={example.city} loading="lazy" />
                        <div className="wh-example-name">{example.city}</div>
                      </div>
                    ))}
                  </div>

                  <div className="wh-curated-tags">
                    {CURATED_TAGS.map((tag) => (
                      <span key={tag.label} className="wh-curated-tag">
                        {tag.icon}
                        {tag.label}
                      </span>
                    ))}
                  </div>

                  <div className="wh-explore-wrap">
                    <Link
                      to="/search/worldranking/results/World/Best%20for%20Nomads"
                      state={{
                        selectedGoal: "World Ranking",
                        selectedFilters: {
                          continent: "World",
                          goalOption: "Best for Nomads",
                        },
                      }}
                      className="wh-explore-btn"
                    >
                      Explore destinations →
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="wh-journey">
            <div className="wh-section wh-journey-inner">
              <h2 className="wh-journey-title">
                Your journey,{" "}
                <span className="wh-highlight">wherever it takes you.</span>
              </h2>
              <div className="wh-journey-visual">
                <img
                  src="/images/home/journey-steps.webp"
                  alt="Discover, personalise, plan, live and thrive: travel photos, a coastal village with a priorities checklist, a laptop with a calendar, and a woman working at a seaside café"
                  loading="lazy"
                />
              </div>

              <div className="wh-journey-steps">
                {JOURNEY_STEPS.map((step, index) => (
                  <div
                    key={step.title}
                    className={`wh-journey-step${
                      index === JOURNEY_STEPS.length - 1 ? " is-last" : ""
                    }`}
                  >
                    <span className="wh-journey-step-icon" aria-hidden="true">
                      {step.icon}
                    </span>
                    <div>
                      <h3 className="pw wh-journey-step-title">{step.title}</h3>
                      <div
                        className={`pw wh-journey-step-text${
                          step.small ? " is-small" : ""
                        }`}
                      >
                        {step.text}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="wh-support">
            <div className="wh-section wh-support-inner">
              <h2 className="wh-support-title">
                Get support{" "}
                <span className="wh-highlight">wherever life takes you</span>
              </h2>
              <p className="wh-support-sub">
                Six ways to navigate life, work and business abroad.
              </p>

              <div className="wh-support-grid">
                <div className="wh-support-column">
                  {leftSupportCards.map(renderSupportCard)}
                </div>
                <SupportVisual
                  src="/images/home/support-woman.webp"
                  alt="Smiling woman working on a laptop on a terrace overlooking Lisbon"
                />
                <div className="wh-support-column">
                  {rightSupportCards.map(renderSupportCard)}
                </div>
              </div>
            </div>
          </section>

          <section className="wh-host">
            <div className="wh-section wh-host-inner">
              <div className="wh-host-panel">
                <img
                  src="/images/home/host-welcome.jpg"
                  alt="Host welcoming nomads into a bright coworking space"
                  className="wh-host-img"
                  loading="lazy"
                />
                <div className="wh-host-fade" aria-hidden="true" />
                <div className="wh-host-copy">
                  <h2>
                    Have a space?
                    <br />
                    <span>Welcome the world.</span>
                  </h2>
                  <p>
                    Open your space to a global community of remote
                    professionals, creators and explorers.
                  </p>
                  <a
                    href="https://host.wono.co"
                    className="wh-host-cta"
                    onClick={(event) => {
                      event.preventDefault();
                      goToHosts();
                    }}
                  >
                    Become a Host →
                  </a>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    </>
  );
};

export default AiHome;
