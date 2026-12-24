import React, { useEffect, useRef, useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import logo from "../assets/WONO_LOGO_Black_TP.svg";
import { useSelector } from "react-redux";
import { Drawer, Avatar, Popover, CircularProgress } from "@mui/material";
import { IoCloseSharp } from "react-icons/io5";
import { LuMenu, LuX } from "react-icons/lu";
import { FiChevronDown, FiUser } from "react-icons/fi";
import useAuth from "../hooks/useAuth";
import useNomadLoginState from "../hooks/useNomadLoginState";
import AiContainer from "./AiContainer";
import useLogout from "../hooks/useLogout";
import { clearStoredLoginState } from "../hooks/useNomadLoginState";
import useLocationContentAvailability from "../hooks/useLocationContentAvailability";
import { readSelectedDestination } from "../utils/selectedDestinationSession";
import { destroyActiveGuide } from "../utils/driverGuide";
import "./AiHeader.css";

const VALUE_ADDED_SERVICES = [
  { label: "Visa Support", to: "/visa-support" },
  { label: "Activation Support", to: "/overall-activation-support" },
  { label: "Company Setup", to: "/new-company-setup" },
  { label: "Consultation", to: "/consultation" },
  { label: "Workation", to: "/workation" },
];

const AiHeader = ({
  onMenuToggle,
  isMenuOpen = false,
  isMenuDrawer = false,
  menuId,
}) => {
  const [open, setOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState(null);
  const [isLogoutLoading, setIsLogoutLoading] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const servicesRef = useRef(null);

  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const view = searchParams.get("view");
  const formData = useSelector((state) => state.location.formValues);

  const isAiListingsMapPage = location.pathname === "/listings";
  const isAiListingsListPage = location.pathname === "/listings-list";
  const isAiDestinationListingsPage =
    location.pathname === "/verticals" ||
    isAiListingsMapPage ||
    isAiListingsListPage;
  const showToggle =
    location.pathname.includes("verticals") || isAiDestinationListingsPage;
  const isAiEditorialPage =
    location.pathname.startsWith("/blog") ||
    location.pathname.startsWith("/news");
  const isAiDetailCategoryHeaderPage =
    location.pathname === "/blog/blog-details" ||
    location.pathname === "/news/news-details" ||
    location.pathname.startsWith("/places/") ||
    location.pathname.startsWith("/events/") ||
    location.pathname.startsWith("/listings/");
  const activeDetailCategory = [
    { type: "blog", path: "/blog/blog-details" },
    { type: "news", path: "/news/news-details" },
    { type: "places", path: "/places/" },
    { type: "events", path: "/events/" },
  ].find(({ path }) => location.pathname.startsWith(path))?.type;
  const shouldCheckNewsBlogLinks =
    showToggle ||
    isAiEditorialPage ||
    location.pathname.startsWith("/listings");

  const countryParam = searchParams.get("country") || formData?.country || "";
  const locationParam =
    searchParams.get("location") ||
    searchParams.get("state") ||
    formData?.location ||
    "";
  const categoryParam = searchParams.get("category") || formData?.category || "";

  const buildListingsQuery = () => {
    const params = new URLSearchParams();
    if (countryParam) params.set("country", countryParam);
    if (locationParam) params.set("location", locationParam);
    if (categoryParam) params.set("category", categoryParam);
    return params.toString();
  };

  const listingsQuery = buildListingsQuery();
  const mapViewLink = listingsQuery
    ? `/listings?${listingsQuery}`
    : "/listings";
  const listViewLink = listingsQuery
    ? `/listings-list?${listingsQuery}`
    : "/listings-list";
  const buildVerticalsToggleLink = (nextView = "") => {
    const params = new URLSearchParams(location.search);
    const country = params.get("country") || formData?.country || "";
    const state =
      params.get("state") || params.get("location") || formData?.location || "";

    if (country) params.set("country", country);
    if (state) {
      params.set("state", state);
      params.delete("location");
    }

    if (nextView) {
      params.set("view", nextView);
    } else {
      params.delete("view");
    }

    const query = params.toString();
    return query ? `${location.pathname}?${query}` : location.pathname;
  };
  const verticalsMapViewLink = buildVerticalsToggleLink("map");
  const verticalsListViewLink = buildVerticalsToggleLink();

  const { auth } = useAuth();
  const logout = useLogout();
  const hasNomadLoginState = useNomadLoginState();
  const isLoggedIn = Boolean(auth?.user) || hasNomadLoginState;
  const userInitial = auth?.user?.fullName?.charAt(0)?.toUpperCase() || "A";
  const openPopover = Boolean(anchorEl);

  const handleAvatarClick = (event) => setAnchorEl(event.currentTarget);
  const handlePopoverClose = () => setAnchorEl(null);

  useEffect(() => {
    if (!servicesOpen) return undefined;

    const handleOutsideClick = (event) => {
      if (servicesRef.current && !servicesRef.current.contains(event.target)) {
        setServicesOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setServicesOpen(false);
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [servicesOpen]);

  useEffect(() => {
    setServicesOpen(false);
    setOpen(false);
  }, [location.pathname, location.search]);

  const handleProfileMenuClick = () => {
    navigate("/profile?tab=profile");
    handlePopoverClose();
  };

  const handleSignOut = async () => {
    if (isLogoutLoading) return;
    setIsLogoutLoading(true);
    handlePopoverClose();

    try {
      if (auth?.user) {
        await logout();
      }
      const nextSearchParams = new URLSearchParams(location.search);
      nextSearchParams.delete("login");
      clearStoredLoginState();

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
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      setIsLogoutLoading(false);
    }
  };

  const getNomadLoginRedirectPath = () => {
    const authPages = new Set([
      "/signup",
      "/login",
      "/forgot-password",
    ]);

    if (authPages.has(location.pathname)) {
      return "/";
    }

    return `${location.pathname}${location.search}`;
  };

  const handleNavigation = (path) => {
    navigate(path);
    setOpen(false);
  };

  const goToHosts = () => {
    if (window.location.hostname.includes("localhost")) {
      window.location.href = "http://host.localhost:5173";
    } else {
      window.location.href = "https://host.wono.co";
    }
  };

  const goToHostssMain = () => {
    if (
      window.location.hostname === "localhost" ||
      window.location.hostname === "wono.co" ||
      window.location.hostname === "www.wono.co"
    ) {
      navigate("/");
      return;
    }

    window.location.href = "https://wono.co/";
  };

  const stateParam =
    searchParams.get("state") ||
    searchParams.get("location") ||
    formData?.state ||
    formData?.location ||
    "";

  const formatStateLabel = (value) =>
    decodeURIComponent(value)
      .replace(/[-_]+/g, " ")
      .split(" ")
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(" ");

  const selectedDestination = readSelectedDestination();
  const normalizedStateParam = stateParam?.trim().toLowerCase();
  const normalizedCountryParam = countryParam?.trim().toLowerCase();
  const matchedSessionTitle =
    selectedDestination?.city === normalizedStateParam &&
    selectedDestination?.country === normalizedCountryParam
      ? selectedDestination?.title
      : "";
  const rawStateLabel =
    location.state?.selectedStateLabel ||
    matchedSessionTitle ||
    (stateParam ? formatStateLabel(stateParam) : "");
  const stateLabel = rawStateLabel ? formatStateLabel(rawStateLabel) : "";
  const eventsLabel = stateLabel ? `${stateLabel} Events` : "Events";
  const placesLabel = stateLabel ? `${stateLabel} Places` : "Places";
  const newsLabel = stateLabel ? `${stateLabel} News` : "News";
  const blogLabel = stateLabel ? `${stateLabel} Blog` : "Blog";
  const { hasBlogs, hasNews, hasNewsOrBlogs } = useLocationContentAvailability({
    enabled: shouldCheckNewsBlogLinks,
    keyword: stateParam,
  });
  const showNewsBlogLinks =
    shouldCheckNewsBlogLinks && hasNewsOrBlogs && !isAiDestinationListingsPage;
  const showDetailCategoryLinks = isAiDetailCategoryHeaderPage;
  const showDestinationCategoryLinks =
    showDetailCategoryLinks || showNewsBlogLinks;
  const shouldLockListingDetailHeaderLinks =
    location.pathname.startsWith("/listings/");

  const currentSearch =
    location.search ||
    location.state?.sourceSearch ||
    location.state?.returnTo?.search ||
    "";
  const buildEditorialListingsLink = (category) => {
    const params = new URLSearchParams(currentSearch);
    const country = params.get("country") || countryParam;
    const selectedLocation =
      params.get("location") || params.get("state") || locationParam;

    if (country) params.set("country", country);
    if (selectedLocation) params.set("location", selectedLocation);
    params.delete("state");
    params.set("category", category);

    return `/listings-list?${params.toString()}`;
  };
  const eventsListingsLink = buildEditorialListingsLink("annualevents");
  const placesListingsLink = buildEditorialListingsLink("places");
  const newsListingsLink = buildEditorialListingsLink("news");
  const blogsListingsLink = buildEditorialListingsLink("blogs");
  const aiVerticalsToggleState = (() => {
    const stateFromRoute = location.state || {};
    let fallbackBadges = [];

    if (typeof window !== "undefined") {
      try {
        const raw = window.sessionStorage.getItem("aiSearchBarBadges");
        const parsed = raw ? JSON.parse(raw) : [];
        fallbackBadges = Array.isArray(parsed) ? parsed : [];
      } catch {
        fallbackBadges = [];
      }
    }

    return {
      ...stateFromRoute,
      searchBarBadges: stateFromRoute?.searchBarBadges || fallbackBadges || [],
      selectedFilters: stateFromRoute?.selectedFilters,
      breadcrumbFilters: {
        continent:
          formData?.continent ||
          stateFromRoute?.breadcrumbFilters?.continent ||
          "",
        country:
          formData?.country || stateFromRoute?.breadcrumbFilters?.country || "",
        location:
          formData?.location ||
          stateFromRoute?.breadcrumbFilters?.location ||
          "",
      },
    };
  })();

  const headerLinks = [
    // { id: 1, text: "Home", to: "/" },
    {
      id: 2,
      type: "events",
      text: eventsLabel,
      to: eventsListingsLink,
    },
    {
      id: 3,
      type: "places",
      text: placesLabel,
      to: placesListingsLink,
    },
    { id: 4, type: "blog", text: blogLabel, to: blogsListingsLink },
    { id: 5, type: "news", text: newsLabel, to: newsListingsLink },
    // { id: 4, type: "offers", text: offersLabel },
  ];

  const shouldShowDestinationCategoryLink = (item) => {
    if (showDetailCategoryLinks) {
      return ["events", "places", "blog", "news"].includes(item.type);
    }

    if (showNewsBlogLinks) {
      return (
        (item.type === "news" && hasNews) ||
        (item.type === "blog" && hasBlogs) ||
        item.type === "offers"
      );
    }

    return true;
  };

  const shouldShowHeaderLinks =
    location.pathname.startsWith("/listings") &&
    !location.pathname.startsWith("/listings");

  const MenuIcon = isMenuDrawer && isMenuOpen ? LuX : LuMenu;

  return (
    <div
      className={`aih bg-white/95 backdrop-blur-md ${shouldLockListingDetailHeaderLinks ? "lg:py-1" : ""}`}
    >
      <AiContainer
        padding={false}
        className="!mx-0 !min-w-0 !max-w-none !px-4 md:!px-20"
      >
        <div
          className={`relative flex py-3 justify-between items-center lg:py-[0.625rem] ${
            shouldLockListingDetailHeaderLinks ? "lg:min-h-[72px]" : ""
          }`}
        >
          {/* Logo */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={onMenuToggle}
              className="mr-2 grid h-11 w-11 shrink-0 place-items-center lg:absolute lg:-left-[52px] lg:top-1/2 lg:mr-0 lg:-translate-y-1/2 rounded-[10px] text-[#0b1a35] transition-colors hover:bg-[#eef7fd] hover:text-[#0877b3]"
              aria-label={isMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={isMenuOpen}
              aria-controls={menuId}
            >
              <MenuIcon size={24} strokeWidth={1.7} aria-hidden="true" />
            </button>
            <div
              onClick={goToHostssMain}
              className="w-24 h-10 lg:w-48 overflow-x-hidden rounded-lg flex gap-8 justify-start items-start cursor-pointer"
            >
              <img
                src={logo}
                alt="logo"
                className="w-fit h-full object-contain"
              />
            </div>
            <div className="min-w-[80px] hidden lg:block">
              {showToggle && (
                <ul>
                  {(isAiListingsListPage ||
                    (!isAiListingsMapPage && view !== "map")) && (
                    <li className="flex items-center">
                      <div className="p-4 px-0 whitespace-nowrap">
                        <Link
                          to={
                            isAiListingsListPage
                              ? mapViewLink
                              : verticalsMapViewLink
                          }
                          onClick={destroyActiveGuide}
                          state={aiVerticalsToggleState}
                          data-tour="verticals-map-view-link"
                          className="group relative text-md text-black"
                        >
                          <span className="relative z-10 group-hover:font-bold mb-2 text-sm font-semibold">
                            Map view
                          </span>
                          <span className="absolute left-0 bottom-0 top-6 w-0 h-[2px] bg-primary-blue transition-all duration-300 group-hover:w-full"></span>
                        </Link>
                      </div>
                    </li>
                  )}

                  {(isAiListingsMapPage || view === "map") && (
                    <li className="flex items-center">
                      <div className="p-4 px-0 whitespace-nowrap">
                        <Link
                          to={
                            isAiListingsMapPage
                              ? listViewLink
                              : verticalsListViewLink
                          }
                          onClick={destroyActiveGuide}
                          state={aiVerticalsToggleState}
                          data-tour="verticals-list-view-link"
                          className="group relative text-md text-black"
                        >
                          <span className="relative z-10 group-hover:font-bold mb-2 text-sm font-semibold">
                            List view
                          </span>
                          <span className="absolute left-0 bottom-0 top-6 w-0 h-[2px] bg-primary-blue transition-all duration-300 group-hover:w-full"></span>
                        </Link>
                      </div>
                    </li>
                  )}
                </ul>
              )}
            </div>
          </div>

          {/* Main Nav */}
          <div className="w-full">
            {shouldShowHeaderLinks && (
              <ul className="hidden xl:flex sm:hidden gap-8 justify-end flex-1">
                {headerLinks.map((item) => {
                  const isActive =
                    item.to === "/"
                      ? location.pathname === "/"
                      : location.pathname.startsWith(item.to);

                  return (
                    <li key={item.id} className="flex items-center">
                      <div className="p-4 px-0 whitespace-nowrap">
                        <Link
                          to={item.to}
                          className="group relative text-md text-black"
                        >
                          <span
                            className={`relative z-10 mb-8 uppercase ${
                              isActive ? "text-black" : "group-hover:font-bold"
                            }`}
                          >
                            {item.text}
                          </span>
                          <span
                            className={`absolute left-0 bottom-0 top-6 block h-[2px] bg-primary-blue transition-all duration-300 
                              ${isActive ? "w-full" : "w-0 group-hover:w-full"}`}
                          ></span>
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Right Section - Desktop */}
          <div
            className={`hidden lg:flex items-center ${
              shouldLockListingDetailHeaderLinks
                ? "lg:absolute lg:right-0 lg:top-1 lg:h-[72px] lg:z-50"
                : ""
            }`}
          >
            <div className="aih-actions">
              {showDestinationCategoryLinks && (
                <ul className="flex items-center gap-6">
                  {headerLinks
                    .filter(shouldShowDestinationCategoryLink)
                    .map((item) => (
                      <li key={item.id} className="flex items-center">
                        <Link
                          to={item.to}
                          aria-current={activeDetailCategory === item.type ? "page" : undefined}
                          className="group relative text-md text-black font-semibold whitespace-nowrap"
                        >
                          <span className="relative z-10 group-hover:font-bold mb-2 text-sm whitespace-nowrap">
                            {item.text}
                          </span>
                          <span className={`absolute left-0 bottom-0 top-6 h-[2px] bg-primary-blue transition-all duration-300 ${activeDetailCategory === item.type ? "w-full" : "w-0 group-hover:w-full"}`}></span>
                        </Link>
                      </li>
                    ))}
                </ul>
              )}

              {!showDestinationCategoryLinks && (
                <>
                  <div className="aih-services-wrap" ref={servicesRef}>
                    <button
                      type="button"
                      className="aih-nav-item"
                      aria-haspopup="menu"
                      aria-expanded={servicesOpen}
                      onClick={() => setServicesOpen((value) => !value)}
                    >
                      <span className="aih-services-label">
                        Value Added Services
                      </span>
                      <FiChevronDown
                        size={16}
                        className={`aih-services-chevron${
                          servicesOpen ? " is-open" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {servicesOpen && (
                      <div
                        className="aih-services-menu"
                        role="menu"
                        aria-label="Value Added Services"
                      >
                        {VALUE_ADDED_SERVICES.map((service) => (
                          <Link
                            key={service.to}
                            to={service.to}
                            role="menuitem"
                            className="aih-services-link"
                            onClick={() => setServicesOpen(false)}
                          >
                            {service.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                  <Link
                    to="/become-a-contributor"
                    className="aih-nav-item aih-contributor-link"
                  >
                    Become a Contributor
                  </Link>
                </>
              )}

              <button
                type="button"
                onClick={goToHosts}
                className="aih-nav-item aih-host-link"
              >
                Become a Host
              </button>

              <span className="aih-divider" aria-hidden="true" />

              {!isLoggedIn && (
                <Link
                  to={`/login${location.search}`}
                  state={{ redirectTo: getNomadLoginRedirectPath() }}
                  data-tour="home-login-link"
                  className="aih-login-btn"
                >
                  Login as Nomad
                </Link>
              )}

              {!isLoggedIn && (
                <button
                  type="button"
                  className="aih-profile-btn aih-profile-btn--guest"
                  onClick={handleAvatarClick}
                  aria-label="Account menu"
                  aria-haspopup="menu"
                  aria-expanded={openPopover}
                >
                  <span className="aih-profile-avatar" aria-hidden="true">
                    <FiUser size={16} />
                  </span>
                  <FiChevronDown
                    size={14}
                    className="aih-profile-chevron"
                    aria-hidden="true"
                  />
                </button>
              )}

              {isLoggedIn && (
                <button
                  type="button"
                  className="aih-profile-btn"
                  onClick={handleAvatarClick}
                  aria-label="Profile menu"
                  aria-haspopup="menu"
                  aria-expanded={openPopover}
                >
                  <span className="aih-profile-avatar" aria-hidden="true">
                    {userInitial}
                  </span>
                  <FiChevronDown
                    size={14}
                    className="aih-profile-chevron"
                    aria-hidden="true"
                  />
                </button>
              )}
            </div>
          </div>

          {/* Mobile Menu Button */}
          <div className="h-full px-2 lg:hidden flex items-center gap-2">
            {isLoggedIn && (
              <Avatar
                onClick={handleAvatarClick}
                className="bg-primary-blue"
                sx={{
                  cursor: "pointer",
                  width: 32,
                  height: 32,
                  fontSize: "0.9rem",
                  fontWeight: 600,
                  backgroundColor: "#0877b3",
                }}
              >
                {userInitial}
              </Avatar>
            )}

            <Popover
              open={openPopover}
              anchorEl={anchorEl}
              onClose={handlePopoverClose}
              anchorOrigin={{
                vertical: "bottom",
                horizontal: "right",
              }}
              transformOrigin={{
                vertical: "top",
                horizontal: "right",
              }}
              slotProps={{
                paper: {
                  style: {
                    marginTop: "8px",
                    borderRadius: "12px",
                    border: "1px solid #e3e8ee",
                    boxShadow: "0 12px 32px rgba(11,26,53,0.12)",
                    overflow: "hidden",
                  },
                },
              }}
            >
              <div className="aih-menu" role="menu" aria-label="Profile">
                {!isLoggedIn && (
                  <Link
                    to={`/login${location.search}`}
                    role="menuitem"
                    state={{ redirectTo: getNomadLoginRedirectPath() }}
                    onClick={handlePopoverClose}
                    className="aih-menu-item"
                  >
                    Login as Nomad
                  </Link>
                )}
                {isLoggedIn && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleProfileMenuClick}
                      className="aih-menu-item"
                    >
                      Profile
                    </button>
                    <div className="aih-menu-sep" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleSignOut}
                      disabled={isLogoutLoading}
                      className="aih-menu-item aih-menu-item--danger"
                    >
                      {isLogoutLoading ? (
                        <CircularProgress size={16} sx={{ color: "#b42318" }} />
                      ) : (
                        "Log out"
                      )}
                    </button>
                  </>
                )}
              </div>
            </Popover>

            <button
              onClick={() => setOpen(true)}
              className={`rounded-lg text-subtitle text-black ${onMenuToggle ? "hidden" : ""}`}
            >
              ☰
            </button>
          </div>

          {/* Mobile Drawer */}
          <Drawer
            sx={{
              "& .MuiDrawer-paper": {
                width: {
                  xs: "85%",
                  sm: "400px",
                },
              },
            }}
            anchor="left"
            open={open}
            onClose={() => setOpen(false)}
          >
            <div className="flex flex-col h-full justify-between">
              <ul className="flex flex-col gap-2 p-4">
                <div className="flex justify-end w-full">
                  <span
                    className="text-title cursor-pointer text-black"
                    onClick={() => setOpen(false)}
                  >
                    <IoCloseSharp />
                  </span>
                </div>

                {(shouldShowHeaderLinks || showDestinationCategoryLinks) &&
                  headerLinks
                    .filter(shouldShowDestinationCategoryLink)
                    .map((item) => (
                      <li key={item.id} className="items-center text-center">
                        <div
                          onClick={() => item.to && handleNavigation(item.to)}
                          className={`py-4 ${item.to ? "cursor-pointer" : "cursor-default"}`}
                        >
                          <p className="text-secondary-dark text-lg">
                            {item.text}
                          </p>
                        </div>
                        <div className="h-[0.2px] bg-gray-300"></div>
                      </li>
                    ))}

                <li className="items-center text-center">
                  <div
                    onClick={() => handleNavigation("/become-a-contributor")}
                    className="py-4 cursor-pointer"
                  >
                    <p className="text-secondary-dark text-lg">
                      Become a Contributor
                    </p>
                  </div>
                  <div className="h-[0.2px] bg-gray-300"></div>
                </li>

                <li className="items-center text-center">
                  <div
                    onClick={() => {
                      goToHosts();
                      setOpen(false);
                    }}
                    className="py-4 cursor-pointer"
                  >
                    <p className="text-secondary-dark text-lg ">
                      Become a Host
                    </p>
                  </div>
                  <div className="h-[0.2px] bg-gray-300"></div>
                </li>

                {!isLoggedIn && (
                  <li className="px-4 py-4">
                    <Link
                      to={`/login${location.search}`}
                      state={{ redirectTo: getNomadLoginRedirectPath() }}
                      onClick={() => setOpen(false)}
                      className="flex w-full items-center justify-center rounded-xl bg-[#0877b3] hover:bg-[#066594] transition-colors px-5 py-3 text-base font-semibold text-white"
                    >
                      Login as Nomad
                    </Link>
                  </li>
                )}

                {/* {auth?.user ? (
                  <>
                    <li className="items-center text-center">
                      <div
                        onClick={() => {
                          handleNavigation("/profile?tab=profile");
                        }}
                        className="py-4 cursor-pointer"
                      >
                        <p className="text-secondary-dark text-lg">Profile</p>
                      </div>
                      <div className="h-[0.2px] bg-gray-300"></div>
                    </li>
                    <li className="items-center text-center">
                      <div
                        onClick={() => {
                          handleNavigation("/profile?tab=favorites");
                        }}
                        className="py-4 cursor-pointer"
                      >
                        <p className="text-secondary-dark text-lg">Favorites</p>
                      </div>
                      <div className="h-[0.2px] bg-gray-300"></div>
                    </li>

                    <li className="items-center text-center">
                      <div
                        onClick={async () => {
                          if (isLogoutLoading) return;
                          await handleSignOut();
                          setOpen(false);
                        }}
                        className="py-4 cursor-pointer flex justify-center"
                      >
                        {isLogoutLoading ? (
                          <CircularProgress size={20} />
                        ) : (
                          <p className="text-secondary-dark text-lg">Log Out</p>
                        )}
                      </div>
                    </li>
                  </>
                ) : (
                  <div className="flex justify-center py-4">
                    <PrimaryButton
                      title="Login"
                      padding="py-3"
                      uppercase
                      handleSubmit={() => {
                        navigate("/login");
                        setOpen(false);
                      }}
                      className="bg-[#FF5757] flex text-white font-[500] capitalize hover:bg-[#E14C4C] w-full sm:w-[7rem]"
                    />
                  </div>
                )} */}
              </ul>

              {/* Drawer Footer */}
              <div className="w-full text-center flex flex-col gap-4 items-center py-4">
                <div className="flex w-full flex-col gap-2 text-small md:text-small">
                  <hr />
                  <span>
                    &copy; Copyright {new Date().getFullYear()} -{" "}
                    {(new Date().getFullYear() + 1).toString().slice(-2)}
                  </span>
                  <span>WoNo. All rights reserved</span>
                </div>
              </div>
            </div>
          </Drawer>
        </div>
      </AiContainer>
    </div>
  );
};

export default AiHeader;
