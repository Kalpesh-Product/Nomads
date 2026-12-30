import { useEffect, useState } from "react";
import { Tooltip } from "@mui/material";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import {
  clearStoredLoginState,
  readStoredLoginState,
} from "../hooks/useNomadLoginState";
import useAuth from "../hooks/useAuth";
import useContributorRoleSync from "../hooks/useContributorRoleSync";
import useLogout from "../hooks/useLogout";
import {
  LuArrowLeftRight,
  LuAward,
  LuBriefcase,
  LuChartNoAxesColumn,
  LuChevronDown,
  LuContact,
  LuDatabase,
  LuFileText,
  LuGlobe,
  LuHandHelping,
  LuHeart,
  LuHouse,
  LuKeyRound,
  LuLaptop,
  LuLayers,
  LuLogOut,
  LuMessagesSquare,
  LuPencil,
  LuSearch,
  LuStar,
  LuStore,
  LuUser,
  LuUsers,
} from "react-icons/lu";
import { companyLocationsQueryOptions } from "../utils/classicSearchLocations";
import "./AiSidebar.css";

const gatedRecommendationLabels = new Set([
  "Work From Anywhere",
  "Increase Your Savings",
  "Advance Your Career",
  "Find Your Community",
]);

const goalSlugByLabel = {
  "World Ranking": "worldranking",
  "Work From Anywhere": "workfromanywhere",
  "Increase Your Savings": "increaseyoursavings",
  "Advance Your Career": "advanceyourcareer",
  "Find Your Community": "findyourcommunity",
  "Destination Comparison": "destinationcomparison",
};

const getSearchPathForGoal = (goalLabel) => {
  const goalSlug = goalSlugByLabel[goalLabel];
  return goalSlug ? `/search/${goalSlug}/results` : "/search/results";
};

const recommendationItems = [
  {
    label: "World Ranking",
    description:
      "Global suggestions for the best nomad destinations based on the world index which includes 50+ global factors.",
    icon: LuAward,
    path: getSearchPathForGoal("World Ranking"),
  },
  {
    label: "Work From Anywhere",
    description:
      "Custom suggestions to help you discover and work from the best nomad destinations.",
    icon: LuGlobe,
    path: getSearchPathForGoal("Work From Anywhere"),
  },
  {
    label: "Increase Your Savings",
    description:
      "Tailored nomad destination suggestions to help you increase your savings as a nomad.",
    icon: LuDatabase,
    path: getSearchPathForGoal("Increase Your Savings"),
  },
  {
    label: "Advance Your Career",
    description:
      "Intelligent suggestions to help you find the most suitable nomad destinations to advance your career.",
    icon: LuChartNoAxesColumn,
    path: getSearchPathForGoal("Advance Your Career"),
  },
  {
    label: "Find Your Community",
    description:
      "Find like minded individuals & communities as per your preferences from nomad destinations.",
    icon: LuUsers,
    path: getSearchPathForGoal("Find Your Community"),
  },
  { label: "Classic Search", icon: LuSearch, path: "/manual-search" },
  {
    label: "Destination Comparison",
    description:
      "Compare 2-4 nomad destinations side by side on the factors behind any WoNo attribute.",
    icon: LuArrowLeftRight,
    path: getSearchPathForGoal("Destination Comparison"),
    // Testing-phase gate — staff turn this on per nomad user in Master
    // Panel until the feature is verified and made public. See
    // hasDestinationComparisonAccess on NomadUser and useContributorRoleSync.
    flag: "hasDestinationComparisonAccess",
  },
];

const valueAdditionItems = [
  { label: "VISA Support", icon: LuContact, path: "/visa-support" },
  {
    label: "Activation Support",
    icon: LuHouse,
    path: "/overall-activation-support",
  },
  {
    label: "Company Setup",
    icon: LuLayers,
    path: "/new-company-setup",
  },
  { label: "Consultation", icon: LuMessagesSquare, path: "/consultation" },
  { label: "Workation", icon: LuLaptop, path: "/workation" },
  {
    label: "Apply for Jobs",
    icon: LuBriefcase,
    badge: "Coming soon",
  },
];

const becomeHostItem = { label: "Become a Host", icon: LuStore };

const profileItems = [
  { label: "My Profile", icon: LuUser, tab: "profile" },
  { label: "Favorites", icon: LuHeart, tab: "favorites" },
  { label: "Reviews", icon: LuStar, tab: "reviews" },
  {
    label: "Value Added Requests",
    icon: LuHandHelping,
    path: "/value-added-requests",
  },
  { label: "Change Password", icon: LuKeyRound, tab: "password" },
];

const contributionsItem = {
  label: "Contributions",
  icon: LuFileText,
  path: "/contributions",
};
const contributorFlags = [
  "isBlogger",
  "isNewsWriter",
  "isEventWriter",
  "isPlaceWriter",
];
const contributionPaths = ["/contributions", "/contributions-2"];

const becomeContributorItem = {
  label: "Become a Contributor",
  icon: LuPencil,
  path: "/become-a-contributor",
};

const normalizePath = (path) => path.replace(/\/$/, "") || "/";
const isPathWithin = (path, base) =>
  path === base || path.startsWith(`${base}/`);
// Visa cases live under /visa-support but belong to Value Added Requests.
const isVisaCasePath = (path) => path.startsWith("/visa-support/case/");
const isPartnerRequestPath = (path) =>
  isPathWithin(path, "/value-added-requests") || isVisaCasePath(path);
const isValueAdditionActive = (path, item) =>
  Boolean(item.path) && !isVisaCasePath(path) && isPathWithin(path, item.path);

const SidebarItem = ({ item, needsLogin, onClick }) => {
  const Icon = item.icon;

  return (
    <li>
      <Tooltip
        title={needsLogin ? "Login required" : ""}
        placement="right"
        arrow
        describeChild
        disableTouchListener
        slotProps={{ popper: { sx: { zIndex: 2200 } } }}
      >
        <button
          type="button"
          className="ais-item"
          aria-current={item.active ? "page" : undefined}
          aria-disabled={item.badge ? true : undefined}
          onClick={() => onClick(item)}
        >
          <Icon
            size={20}
            strokeWidth={1.7}
            className="ais-item-icon"
            aria-hidden="true"
          />
          <span className={item.badge ? "ais-item-label" : undefined}>
            {item.label}
          </span>
          {item.badge && <span className="ais-badge">{item.badge}</span>}
        </button>
      </Tooltip>
    </li>
  );
};

const SidebarSection = ({ id, title, isOpen, onToggle, children }) => (
  <section className="ais-section">
    <button
      type="button"
      className="ais-heading"
      onClick={onToggle}
      aria-expanded={isOpen}
      aria-controls={id}
    >
      {title}
      <LuChevronDown size={16} aria-hidden="true" />
    </button>
    <ul id={id} className={isOpen ? "ais-items" : "hidden"}>
      {children}
    </ul>
  </section>
);

const AiSidebar = ({ id, isOpen, isDrawer = false, onNavigate }) => {
  const [isRecommendationsOpen, setIsRecommendationsOpen] = useState(true);
  const [isValueAdditionsOpen, setIsValueAdditionsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { auth } = useAuth();
  useContributorRoleSync();
  const logout = useLogout();
  const userFullName = auth?.user?.fullName?.trim() || "Profile";
  const isContributor = contributorFlags.some((flag) =>
    Boolean(auth?.user?.[flag]),
  );

  useEffect(() => {
    queryClient.prefetchQuery(companyLocationsQueryOptions);
  }, [queryClient]);

  useEffect(() => {
    const normalizedPath = normalizePath(location.pathname);
    const isAiHomePage = normalizedPath === "/";
    const isProfilePage =
      normalizedPath === "/profile" ||
      isPartnerRequestPath(normalizedPath) ||
      contributionPaths.some((path) => isPathWithin(normalizedPath, path));
    const isValueAdditionPage = valueAdditionItems.some((item) =>
      isValueAdditionActive(normalizedPath, item),
    );

    if (isAiHomePage) {
      setIsRecommendationsOpen(true);
      setIsValueAdditionsOpen(true);
      return;
    }

    setIsRecommendationsOpen(true);
    setIsValueAdditionsOpen(isValueAdditionPage);
    setIsProfileOpen(isProfilePage);
  }, [location.pathname]);

  const isLoggedIn = Boolean(auth?.user) || readStoredLoginState();

  const handleRecommendationClick = (item) => {
    onNavigate?.();
    const params = new URLSearchParams(location.search);
    const targetSearch = params.toString() ? `?${params.toString()}` : "";
    const targetRoute = `${item.path || "/search/results"}${targetSearch}`;

    if (!isLoggedIn && gatedRecommendationLabels.has(item.label)) {
      const goalSlug = goalSlugByLabel[item.label];
      const loginPath = goalSlug ? `/login/${goalSlug}` : "/login";

      navigate(`${loginPath}${location.search}`, {
        state: {
          loginContext: {
            title: item.label,
            description: item.description || "",
          },
          redirectTo: targetRoute,
        },
      });
      return;
    }

    navigate(
      {
        pathname: item.path || "/search/results",
        search: targetSearch,
      },
      {
        state:
          item.path?.includes("/search") && item.path?.includes("/results")
            ? { selectedGoal: item.label }
            : undefined,
      },
    );
  };

  const handleValueAdditionClick = (item) => {
    if (!item.path) return;

    onNavigate?.();
    const params = new URLSearchParams(location.search);
    navigate({
      pathname: item.path,
      search: params.toString() ? `?${params.toString()}` : "",
    });
  };

  const handleProfileClick = (item) => {
    onNavigate?.();
    if (item.path) {
      const params = new URLSearchParams(location.search);
      navigate({
        pathname: item.path,
        search: params.toString() ? `?${params.toString()}` : "",
      });
      return;
    }

    if (!item.tab) return;

    const params = new URLSearchParams(location.search);
    params.set("tab", item.tab);

    navigate({
      pathname: "/profile",
      search: params.toString() ? `?${params.toString()}` : "",
    });
  };

  const getNomadLoginRedirectPath = () => {
    const authPages = new Set(["/signup", "/login", "/forgot-password"]);

    if (authPages.has(location.pathname)) {
      return "/";
    }

    return `${location.pathname}${location.search}`;
  };

  const handleLogInClick = () => {
    onNavigate?.();
    navigate(`/login${location.search}`, {
      state: {
        redirectTo: getNomadLoginRedirectPath(),
      },
    });
  };

  const handleBecomeHostClick = () => {
    if (window.location.hostname.includes("localhost")) {
      window.location.href = "http://host.localhost:5173/";
    } else {
      window.location.href = "https://host.wono.co/";
    }
  };

  const handleBecomeContributorClick = (item) => {
    onNavigate?.();
    const params = new URLSearchParams(location.search);
    navigate({
      pathname: item.path,
      search: params.toString() ? `?${params.toString()}` : "",
    });
  };

  const handleSignOutClick = async () => {
    if (auth?.user) {
      await logout();
    }

    const nextSearchParams = new URLSearchParams(location.search);
    nextSearchParams.delete("login");
    clearStoredLoginState();

    if (isDrawer) {
      onNavigate?.();
      navigate("/login");
      return;
    }

    navigate(
      {
        pathname: "/login",
        search: nextSearchParams.toString()
          ? `?${nextSearchParams.toString()}`
          : "",
      },
      {
        state: {
          redirectTo: `${location.pathname}${location.search}`,
        },
      },
    );
  };

  useEffect(() => {
    document.documentElement.dataset.nomadSidebar =
      isOpen && !isDrawer ? "expanded" : "collapsed";

    return () => {
      delete document.documentElement.dataset.nomadSidebar;
    };
  }, [isOpen, isDrawer]);

  const normalizedPath = normalizePath(location.pathname);
  const redirectGoal = normalizedPath.match(/^\/login\/([^/]+)$/)?.[1];
  const requestedTab =
    new URLSearchParams(location.search).get("tab") || "profile";
  // "Liked" is a section of the Favorites tab.
  const profileTab = requestedTab === "liked" ? "favorites" : requestedTab;
  const withActivePath = (item) => ({
    ...item,
    active: Boolean(item.path) && isPathWithin(normalizedPath, item.path),
  });

  // The login page keeps the goal the visitor was heading to highlighted.
  const recommendations = recommendationItems
    .filter((item) => !item.flag || Boolean(auth?.user?.[item.flag]))
    .map((item) => ({
      ...item,
      active:
        isPathWithin(normalizedPath, item.path) ||
        (Boolean(redirectGoal) && goalSlugByLabel[item.label] === redirectGoal),
    }));
  const profileTabItems = profileItems.map((item) => ({
    ...item,
    active: item.path
      ? isPartnerRequestPath(normalizedPath)
      : normalizedPath === "/profile" && item.tab === profileTab,
  }));
  const visibleProfileItems = [
    ...profileTabItems.slice(0, 3),
    ...(isContributor ? [withActivePath(contributionsItem)] : []),
    ...profileTabItems.slice(3),
  ];

  return (
    <aside
      id={id}
      data-tour={isDrawer ? "home-mobile-sidebar" : "home-sidebar"}
      aria-label="Main navigation"
      className={`ais ${isDrawer ? "ais--drawer" : "ais--inline"} ${
        isOpen ? "is-open" : ""
      }`}
    >
      <nav className="ais-scroll" aria-label="Site sections">
        <SidebarSection
          id="ais-intelligence"
          title="WoNo Intelligence"
          isOpen={isRecommendationsOpen}
          onToggle={() => setIsRecommendationsOpen((prev) => !prev)}
        >
          {recommendations.map((item) => (
            <SidebarItem
              key={item.label}
              item={item}
              needsLogin={!isLoggedIn && gatedRecommendationLabels.has(item.label)}
              onClick={handleRecommendationClick}
            />
          ))}
        </SidebarSection>

        <SidebarSection
          id="ais-services"
          title="Value-Added Services"
          isOpen={isValueAdditionsOpen}
          onToggle={() => setIsValueAdditionsOpen((prev) => !prev)}
        >
          {valueAdditionItems.map((item) => (
            <SidebarItem
              key={item.label}
              item={{
                ...item,
                active: isValueAdditionActive(normalizedPath, item),
              }}
              onClick={handleValueAdditionClick}
            />
          ))}
        </SidebarSection>

        {isLoggedIn && (
          <SidebarSection
            id="ais-profile"
            title="Profile"
            isOpen={isProfileOpen}
            onToggle={() => setIsProfileOpen((prev) => !prev)}
          >
            {visibleProfileItems.map((item) => (
              <SidebarItem
                key={item.label}
                item={item}
                onClick={handleProfileClick}
              />
            ))}
          </SidebarSection>
        )}

        <ul className="ais-items ais-links">
          <SidebarItem
            item={withActivePath(becomeContributorItem)}
            onClick={handleBecomeContributorClick}
          />
          <SidebarItem item={becomeHostItem} onClick={handleBecomeHostClick} />
        </ul>
      </nav>

      <div className="ais-foot">
        {isLoggedIn ? (
          <div className="ais-user">
            <span className="ais-avatar" aria-hidden="true">
              {userFullName.charAt(0).toUpperCase()}
            </span>
            <span className="ais-user-name">{userFullName}</span>
            <button
              type="button"
              className="ais-logout"
              onClick={handleSignOutClick}
              aria-label="Log out"
            >
              <LuLogOut size={20} strokeWidth={1.7} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="ais-login">
            <h3 className="ais-login-title">Made for your goals</h3>
            <p className="ais-login-text">
              Log in to see where you should live, work and save more.
            </p>
            <button
              type="button"
              className="ais-login-btn"
              onClick={handleLogInClick}
            >
              Login as Nomad
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};

export default AiSidebar;
