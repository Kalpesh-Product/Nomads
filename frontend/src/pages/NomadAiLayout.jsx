import {
  Outlet,
  useLocation,
  useNavigate,
  useNavigationType,
} from "react-router-dom";

import Footer from "../components/Footer";
// import { Toaster } from "react-hot-toast";
import { useEffect, useRef, useState } from "react";
import AiHeader from "../components/AiHeader";
import AiSidebar from "../components/AiSidebar";
import AiFooter, { AiBetaBanner } from "../components/AiFooter";
import BackToTopButton from "../components/BackToTopButton";
import AiStickyBackBreadcrumb from "../components/AiStickyBackBreadcrumb";
import { navigateBackWithinApp } from "../utils/navigationHistory";
import { buildSearchResultsReturnTarget } from "../utils/aiSearchResultsNavigation";
import "../contributions.css";

const EXCLUDED_STICKY_BAR_PATHS = new Set([]);

const HIDE_STICKY_BAR_EXACT_PATHS = new Set([
  "/home",
  "/home-logged-in",
  "/search",
]);

const AI_SCROLL_POSITIONS_STORAGE_KEY = "nomadAiScrollPositions";
const DEFAULT_OUTLET_GUTTERS_CLASS = "px-1 md:px-6 lg:px-20";

const getAiScrollPositionKey = (location) =>
  location.key && location.key !== "default"
    ? location.key
    : `${location.pathname}${location.search}${location.hash}`;

const readAiScrollPositions = () => {
  try {
    return JSON.parse(
      window.sessionStorage.getItem(AI_SCROLL_POSITIONS_STORAGE_KEY) || "{}",
    );
  } catch {
    return {};
  }
};

const writeAiScrollPosition = (location, scrollTop) => {
  try {
    const positions = readAiScrollPositions();
    positions[getAiScrollPositionKey(location)] = scrollTop;
    window.sessionStorage.setItem(
      AI_SCROLL_POSITIONS_STORAGE_KEY,
      JSON.stringify(positions),
    );
  } catch {
    // Ignore storage failures so navigation still works in restricted browsers.
  }
};

const readAiScrollPosition = (location) =>
  readAiScrollPositions()[getAiScrollPositionKey(location)];

const SIDEBAR_ID = "nomad-ai-sidebar";
const SIDEBAR_STORAGE_KEY = "nomadAiSidebarOpen";
const SIDEBAR_DEFAULT_OPEN_WIDTH = 1536;

// Remembers the visitor's choice; until they make one, only wide screens start open.
const readSidebarOpen = () => {
  try {
    const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (saved !== null) return saved === "true";
  } catch {
    // Fall through to the default in restricted browsers.
  }
  return window.innerWidth >= SIDEBAR_DEFAULT_OPEN_WIDTH;
};

const HIDE_STICKY_BAR_PREFIXES = [];

const toTitle = (value) =>
  decodeURIComponent(value || "")
    .replace(/[-_]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");

const normalizeBreadcrumbLabel = (segment) => {
  const normalized = (segment || "").toLowerCase();
  if (normalized === "blog") return "Blogs";
  if (normalized === "news") return "News";
  if (normalized === "events") return "Events";
  if (normalized === "places") return "Places";
  if (normalized === "about") return "About";
  if (normalized === "career") return "Career";
  if (normalized === "faq") return "FAQs";
  if (normalized === "privacy") return "Privacy";
  if (normalized === "terms-and-conditions") return "T&C";
  if (normalized === "contact") return "Contact";
  if (normalized === "content-and-copyright")
    return "Content and Copyright Policy";
  if (normalized === "content-use-removal")
    return "Content Use & Removal Policy";
  return toTitle(segment);
};

const contributionBreadcrumbLabels = {
  all: "All Contributions",
  blog: "Blogs",
  news: "News",
  event: "Events",
  places: "Places",
};

const contributionEditBreadcrumbLabels = {
  blog: "Edit Blog",
  news: "Edit News",
  event: "Edit Event",
  places: "Edit Place",
};

const contributionListPaths = new Set([
  "/contributions",
  "/contributions/all",
  "/contributions/blog",
  "/contributions/news",
  "/contributions/event",
  "/contributions/places",
]);

const NomadAiLayout = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const contentRef = useRef(null);
  const isHomePage = location.pathname === "/";

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(readSidebarOpen);
  const isContributionPage = /^\/contributions(?:\/|$)/.test(location.pathname);
  const [isTabletWidth, setIsTabletWidth] = useState(() => window.innerWidth < 1024);
  const isMenuOpen = isTabletWidth ? isMobileSidebarOpen : isSidebarOpen;

  const handleMenuToggle = () => {
    if (isTabletWidth) {
      setIsMobileSidebarOpen((prev) => !prev);
      return;
    }

    const nextOpen = !isSidebarOpen;
    setIsSidebarOpen(nextOpen);
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(nextOpen));
    } catch {
      // The choice just isn't remembered in restricted browsers.
    }
  };

  useEffect(() => {
    const updateTabletWidth = () => setIsTabletWidth(window.innerWidth < 1024);
    window.addEventListener("resize", updateTabletWidth);
    return () => window.removeEventListener("resize", updateTabletWidth);
  }, []);

  useEffect(() => {
    const scrollContainer = contentRef.current;
    if (!scrollContainer) return undefined;

    const restoreScrollTop = (top) => {
      scrollContainer.scrollTo({
        top,
        behavior: "auto",
      });
    };

    const restoreTimers = [];

    if (navigationType === "POP") {
      const savedScrollTop = readAiScrollPosition(location);
      const nextScrollTop = Number.isFinite(savedScrollTop) ? savedScrollTop : 0;

      requestAnimationFrame(() => restoreScrollTop(nextScrollTop));
      restoreTimers.push(
        window.setTimeout(() => restoreScrollTop(nextScrollTop), 150),
        window.setTimeout(() => restoreScrollTop(nextScrollTop), 500),
      );
    } else {
      restoreScrollTop(0);
    }

    return () => {
      restoreTimers.forEach((timer) => window.clearTimeout(timer));
      writeAiScrollPosition(location, scrollContainer.scrollTop);
    };
  }, [location, navigationType]);

  useEffect(() => {
    setIsMobileSidebarOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!isMobileSidebarOpen) return undefined;

    const handleEscape = (event) => {
      if (event.key === "Escape") setIsMobileSidebarOpen(false);
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isMobileSidebarOpen]);

  const shouldShowStickyBar = (() => {
    if (location.pathname === "/") return false;
    if (EXCLUDED_STICKY_BAR_PATHS.has(location.pathname)) return false;
    if (HIDE_STICKY_BAR_EXACT_PATHS.has(location.pathname)) return false;
    if (
      HIDE_STICKY_BAR_PREFIXES.some((prefix) =>
        location.pathname.startsWith(prefix),
      )
    ) {
      return false;
    }
    return true;
  })();

  const isContentDetailPage =
    location.pathname === "/blog/blog-details" ||
    location.pathname === "/news/news-details";
  const isDestinationDetailPage =
    location.pathname.startsWith("/places/") ||
    location.pathname.startsWith("/events/");
  const isDestinationComparisonPage = /^\/destination-comparison\/?$/i.test(location.pathname);

  const routeBreadcrumbs = (() => {
    if (isDestinationComparisonPage) {
      return [{ label: "Destination Comparison" }];
    }

    if (location.pathname.startsWith("/visa-support/case/")) {
      const caseReference = location.pathname.split("/").filter(Boolean).at(-1);
      return [
        {
          label: "Value Added Requests",
          onClick: () => navigate("/value-added-requests"),
        },
        {
          label: caseReference ? decodeURIComponent(caseReference) : "Visa Support Request",
          onClick: null,
          truncate: true,
        },
      ];
    }

    if (
      location.pathname === "/world-rankings" ||
      location.pathname === "/verticals" ||
      location.pathname === "/profile" ||
      location.pathname === "/listings" ||
      location.pathname.startsWith("/manual-search") ||
      location.pathname.startsWith("/search/worldranking/results") ||
      location.pathname.startsWith("/search/workfromanywhere/results") ||
      location.pathname.startsWith("/search/increaseyoursavings/results") ||
      location.pathname.startsWith("/search/advanceyourcareer/results") ||
      location.pathname.startsWith("/search/findyourcommunity/results") ||
      location.pathname.startsWith("/search/destinationcomparison/results") ||
      location.pathname.startsWith("/listings-list") ||
      location.pathname.startsWith("/visa-support") ||
      location.pathname.startsWith("/overall-activation-support") ||
      location.pathname.startsWith("/new-company-setup") ||
      location.pathname.startsWith("/consultation") ||
      location.pathname.startsWith("/workation") ||
      location.pathname.startsWith("/login") ||
      location.pathname.startsWith("/signup") ||
      location.pathname.startsWith("/forgot-password") ||
      location.pathname.startsWith("/reset-password") ||
      location.pathname.startsWith("/become-a-contributor") ||
      location.pathname.startsWith("/about") ||
      location.pathname.startsWith("/privacy") ||
      location.pathname.startsWith("/career") ||
      location.pathname.startsWith("/terms-and-conditions") ||
      location.pathname.startsWith("/faq") ||
      location.pathname.startsWith("/contact") ||
      location.pathname.startsWith("/career") ||
      location.pathname.startsWith("/content-and-copyright") ||
      location.pathname.startsWith("/content-use-removal") ||
      location.pathname.startsWith("/contact")
    ) {
      return [];
    }

    const customBreadcrumbs = contributionListPaths.has(location.pathname)
      ? null
      : location.state?.stickyBreadcrumbs;
    if (Array.isArray(customBreadcrumbs) && customBreadcrumbs.length > 0) {
      return customBreadcrumbs
        .map((item, index) => {
          const isLast = index === customBreadcrumbs.length - 1;
          return {
            label: item?.label,
            onClick:
              !isLast && item?.path
                ? () =>
                    navigate(item.path, {
                      state: item.state ?? {
                        ...location.state,
                      },
                    })
                : null,
            truncate: Boolean(isLast || item?.truncate),
          };
        })
        .filter((item) => item.label);
    }

    const segments = location.pathname.split("/").filter(Boolean);
    if (segments.length === 0) return [];

    const detailStateName = location.state?.selectedStateLabel;

    return segments
      .map((segment, index) => {
        const isLast = index === segments.length - 1;
        const isContributionChild =
          segments[0] === "contributions" &&
          index === 1 &&
          contributionBreadcrumbLabels[segment];
        const isContributionEditItem =
          segments[0] === "contributions" &&
          index === 2 &&
          segment !== "add" &&
          contributionEditBreadcrumbLabels[segments[1]];
        return {
          label:
            isLast && isContentDetailPage && detailStateName
              ? toTitle(detailStateName)
              : isContributionEditItem
                ? contributionEditBreadcrumbLabels[segments[1]]
              : isContributionChild
                ? contributionBreadcrumbLabels[segment]
              : normalizeBreadcrumbLabel(segment),
          onClick: isLast
            ? null
            : () => navigate(`/${segments.slice(0, index + 1).join("/")}`),
          truncate: isLast,
        };
      })
      .filter((item) => item.label);
  })();

  const isAiProductPage = location.pathname.startsWith("/listings/");
  const isProductAlignedPage =
    isAiProductPage ||
    location.pathname.startsWith("/listings-list") ||
    isContentDetailPage ||
    isDestinationDetailPage;
  const stickyBreadcrumbTourId = isAiProductPage
    ? "product-breadcrumb"
    : isContentDetailPage
      ? "content-breadcrumb"
      : isDestinationDetailPage
        ? "detail-breadcrumb"
        : undefined;
  const isBreadcrumbLoading =
    isAiProductPage && Boolean(location.state?.breadcrumbLoading);
  const handleStickyBack = () => {
    const returnTo = location.state?.returnTo;

    if (
      location.pathname === "/verticals" &&
      (location.state?.returnedFromListing || returnTo?.pathname === "/verticals")
    ) {
      const target = buildSearchResultsReturnTarget(
        location.search,
        location.state,
      );

      navigate(target.pathname, {
        state: target.state,
      });
      return;
    }

    if (returnTo?.pathname) {
      navigate(
        {
          pathname: returnTo.pathname,
          search: returnTo.search || "",
        },
        {
          state: {
            ...location.state,
            ...(returnTo.pathname === "/verticals"
              ? { returnedFromListing: true }
              : {}),
          },
        },
      );
      return;
    }

    navigateBackWithinApp(navigate);
  };

  const sidebar = (
    <AiSidebar
      id={SIDEBAR_ID}
      isOpen={isMenuOpen}
      isDrawer={isTabletWidth}
      onNavigate={() => setIsMobileSidebarOpen(false)}
    />
  );

  return (
    <div
      data-destination-comparison-layout={isDestinationComparisonPage || undefined}
      className={`flex flex-col bg-white ${isDestinationComparisonPage ? "h-dvh overflow-hidden" : "h-screen"} ${isContributionPage ? "contributions-layout" : ""}`}
    >
      {/* The header spans the full width, so opening the sidebar never moves it. */}
      <div className="relative z-50 w-full shrink-0">
        <AiHeader
          onMenuToggle={handleMenuToggle}
          isMenuOpen={isMenuOpen}
          menuId={SIDEBAR_ID}
        />
      </div>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
      {sidebar}

      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {isTabletWidth && isMobileSidebarOpen && (
          <div
            className="ais-scrim"
            onClick={() => setIsMobileSidebarOpen(false)}
            aria-hidden="true"
          />
        )}
        {shouldShowStickyBar && (
          <div className="w-full bg-white">
            <div
              className={
                isProductAlignedPage
                  ? "px-3 lg:px-20"
                  : `px-1 md:px-20 ${isContributionPage ? "contributions-breadcrumb" : ""}`
              }
            >
              <div
                className={
                  isProductAlignedPage
                    ? "mx-0"
                    : "mx-0 px-1 sm:px-6 md:px-0"
                }
              >
              <AiStickyBackBreadcrumb
                onBack={handleStickyBack}
                breadcrumbs={routeBreadcrumbs}
                isLoading={isBreadcrumbLoading}
                className="!px-0"
                sticky={false}
                textSizeClassName="text-sm md:text-sm lg:text-base"
                tourId={stickyBreadcrumbTourId}
              />
              </div>
            </div>
          </div>
        )}

        <div
          id="nomad-ai-scroll-container"
          ref={contentRef}
          className={`min-h-0 flex-1 overflow-auto custom-scrollbar-hide ${isDestinationComparisonPage ? "flex flex-col overscroll-y-none" : ""}`}
        >
          <div
            className={
              isHomePage
                ? "min-w-0"
                : isDestinationComparisonPage
                ? `${DEFAULT_OUTLET_GUTTERS_CLASS} grow shrink-0`
                : isContributionPage
                ? "contributions-body min-h-[calc(100vh-100px)] px-1 md:px-6 lg:px-20"
                : isProductAlignedPage
                  ? "px-1 lg:px-20 min-h-[calc(100vh-100px)]"
                  : `${DEFAULT_OUTLET_GUTTERS_CLASS} min-h-[calc(100vh-100px)]`
            }
          >
            <Outlet />
          </div>
          {/* <Toaster /> */}
          {(location.pathname !== "/verticals" ||
            window.innerWidth >= 1024) && <AiFooter />}
          {location.pathname === "/verticals" &&
            new URLSearchParams(location.search).get("view") !== "map" && (
              <AiBetaBanner className="sm:hidden" />
            )}
        </div>
        <BackToTopButton scrollContainerRef={contentRef} />
      </div>
      </div>
    </div>
  );
};

export default NomadAiLayout;
