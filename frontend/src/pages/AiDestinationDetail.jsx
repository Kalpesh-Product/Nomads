import { useCallback, useEffect, useRef, useState } from "react";
import "driver.js/dist/driver.css";
import { Controller, useForm } from "react-hook-form";
import { TextField } from "@mui/material";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AiFillStar, AiOutlineStar } from "react-icons/ai";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  MapPin,
  PenLine,
  Star,
} from "lucide-react";
import { motion as Motion } from "motion/react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import Map from "../components/Map";
import Seo from "../components/Seo";
import LeafRatings from "../components/LeafRatings";
import ReviewCard from "../components/ReviewCard";
import renderStars from "../utils/renderStarts";
import formatCount from "../utils/formatCount";
import ContentShareButton from "../components/ContentShareButton";
import ContentSaveButton from "../components/ContentSaveButton";
import ContentLikeButton from "../components/ContentLikeButton";
import MuiModal from "../components/Modal";
import SecondaryButton from "../components/SecondaryButton";
import { annualEvents, popularPlaces } from "../data/aiDestinationHighlights";
import useAuth from "../hooks/useAuth";
import useLoginRedirect from "../hooks/useLoginRedirect";
import useAxiosPrivate from "../hooks/useAxiosPrivate";
import { showErrorAlert, showSuccessAlert } from "../utils/alerts";
import axios from "../utils/axios";
import { createDriverGuide } from "../utils/driverGuide";
import { noOnlyWhitespace } from "../utils/validators";

const getInitials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2);

const PLACE_DETAIL_GUIDE_SEEN_KEY = "wono-place-detail-guide-seen";
const EVENT_DETAIL_GUIDE_SEEN_KEY = "wono-event-detail-guide-seen";
const ARE_GUIDES_TEMPORARILY_DISABLED = false;
const DETAIL_DISCLAIMER_TOUR_SELECTOR =
  '[data-tour="detail-disclaimer-section"]';

const toValidCoordinate = (value) => {
  if (value === undefined || value === null || String(value).trim() === "") {
    return null;
  }

  const coordinate = Number(value);
  return Number.isFinite(coordinate) ? coordinate : null;
};

const normalizePlaceItem = (place = {}) => ({
  ...place,
  id: place._id || place.id || place.serialNumber || place.placeName,
  title: place.placeName || place.title,
  image: place.mainImage || place.image,
  location: place.address || place.location || place.destination,
  lat: place.latitude ?? place.lat,
  lng: place.longitude ?? place.lng,
  meta: place.rating || place.meta,
  category: place.category || place.placeType,
  region: place.destination || place.region,
  description:
    place.shortDescription || place.description || place.sections?.[0]?.content,
  googleMapsLink: place.googleMapsLink || place.googleMap || "",
});

const normalizeEventItem = (event = {}) => ({
  ...event,
  id: event._id || event.id,
  title: event.eventName || event.title,
  image: event.mainImage || event.image,
  location: event.venue || event.destination || event.location,
  meta: event.month || event.meta,
  subtitle: event.month || event.subtitle,
  description: event.shortDescription || event.description,
});

const getStoredPreviewItem = (search = "") => {
  const previewKey = new URLSearchParams(search).get("previewKey");
  if (!previewKey) return null;

  try {
    const storedItem =
      localStorage.getItem(previewKey) || sessionStorage.getItem(previewKey);
    return storedItem ? JSON.parse(storedItem) : null;
  } catch {
    return null;
  }
};

const normalizeDetailText = (value = "") =>
  String(value)
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const RelatedDestinationCard = ({ item, type, onClick }) => (
  <button
    type="button"
    onClick={() => onClick(item)}
    className="group grid w-full grid-cols-[5.5rem_1fr] gap-3 py-4 text-left first:pt-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue focus-visible:ring-offset-2"
  >
    <span className="aspect-square overflow-hidden rounded-xl bg-slate-100">
      <img
        src={item.image}
        alt={item.title || "Related destination image"}
        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        loading="lazy"
      />
    </span>
    <span className="min-w-0 self-center">
      <span className="line-clamp-2 block text-sm font-bold leading-5 text-black transition group-hover:text-primary-blue">
        {item.title}
      </span>
      <span className="mt-2 flex items-center gap-1.5 text-xs text-black/60">
        {type === "event" ? <CalendarDays size={13} /> : <MapPin size={13} />}
        <span className="truncate">
          {type === "event" ? item.meta || item.location : item.location || item.category}
        </span>
      </span>
    </span>
  </button>
);

const AiDestinationDetail = ({ type }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const redirectToLogin = useLoginRedirect();
  const { eventId, placeId, restaurantId } = useParams();
  const { auth } = useAuth();
  const axiosPrivate = useAxiosPrivate();
  const [isAddReviewOpen, setIsAddReviewOpen] = useState(false);
  const [activeImage, setActiveImage] = useState(null);
  const [selectedReview, setSelectedReview] = useState(null);
  const hasAutoStartedPlaceDetailGuideRef = useRef(false);
  const hasAutoStartedEventDetailGuideRef = useRef(false);
  const isEvent = type === "event";
  const isRestaurant = type === "restaurant";
  const isReviewEnabled = !isRestaurant;
  const fallback = type === "event" ? annualEvents[0] : popularPlaces[0];
  const isPreview = new URLSearchParams(location.search).has("previewKey");
  const { data: eventDetails } = useQuery({
    queryKey: ["eventDetails", eventId],
    queryFn: async () => {
      const response = await axios.get(`/events/${eventId}`);
      return response.data;
    },
    enabled: isEvent && !!eventId && !isPreview,
    refetchOnWindowFocus: false,
  });
  const { data: placeDetails } = useQuery({
    queryKey: ["placeDetails", placeId],
    queryFn: async () => {
      const response = await axios.get(`/places/${placeId}`);
      return response.data;
    },
    enabled: type === "place" && !!placeId,
    refetchOnWindowFocus: false,
  });
  const item = eventDetails
    ? normalizeEventItem(eventDetails)
    : placeDetails
      ? normalizePlaceItem(placeDetails)
      : location.state?.item || getStoredPreviewItem(location.search) || fallback;
  const [likeCount, setLikeCount] = useState(item.likeCount || 0);
  useEffect(() => {
    setLikeCount(item.likeCount || 0);
  }, [item._id, item.likeCount]);
  const relatedDestination = item.destination || item.region || "";
  const { data: relatedDestinationData = [] } = useQuery({
    queryKey: ["relatedDestinationDetails", type, relatedDestination],
    queryFn: async () => {
      const resource = isEvent ? "/events" : "/places";
      const response = await axios.get(resource, {
        params: { destination: relatedDestination },
      });

      return Array.isArray(response.data) ? response.data : [];
    },
    enabled:
      (type === "place" || isEvent) &&
      Boolean(relatedDestination) &&
      !isPreview,
    refetchOnWindowFocus: false,
  });
  const relatedDestinationItems = relatedDestinationData
    .map((relatedItem) =>
      isEvent ? normalizeEventItem(relatedItem) : normalizePlaceItem(relatedItem),
    )
    .filter((relatedItem) => relatedItem.id && relatedItem.id !== item.id)
    .slice(0, 2);
  const mapLatitude = toValidCoordinate(item.lat ?? item.latitude);
  const mapLongitude = toValidCoordinate(item.lng ?? item.longitude);
  const hasMapCoordinates =
    type === "place" && mapLatitude !== null && mapLongitude !== null;
  const placeMapsLink =
    typeof item.googleMapsLink === "string" ? item.googleMapsLink.trim() : "";
  const placeDirectionHref =
    placeMapsLink ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      item.address || item.title,
    )}`;
  const placeMapEmbedQuery =
    [item.title, item.address].filter(Boolean).join(", ") ||
    (mapLatitude !== null && mapLongitude !== null
      ? `${mapLatitude},${mapLongitude}`
      : "");
  const placeMapEmbedUrl = placeMapEmbedQuery
    ? `https://www.google.com/maps?q=${encodeURIComponent(placeMapEmbedQuery)}&output=embed`
    : null;
  const reviewTargetId = isEvent ? eventId : placeId || restaurantId;
  const reviewEndpoint = isEvent ? "/event-reviews" : "/place-reviews";
  const reviewIdParam = isEvent ? "eventId" : "placeId";
  const userId = auth?.user?._id || auth?.user?.id;
  const reviewerName = auth?.user?.fullName?.trim() || "";

  const handleImageOpen = (imageUrl) => {
    if (imageUrl) {
      setActiveImage(imageUrl);
    }
  };

  const handleImageClose = () => {
    setActiveImage(null);
  };

  const handleRelatedDestinationClick = (relatedItem) => {
    const resource = isEvent ? "events" : "places";
    const destinationLabel = relatedItem.destination || relatedDestination || "Destination";
    navigate(`/${resource}/${relatedItem.id}`, {
      state: {
        item: relatedItem,
        selectedStateLabel: destinationLabel,
        stickyBreadcrumbs: [
          { label: destinationLabel },
          { label: relatedItem.title },
        ],
      },
    });
  };

  const goToHostsContentCopyright = () => {
    if (window.location.hostname.includes("localhost")) {
      window.location.href = "http://host.localhost:5173/content-and-copyright";
    } else {
      window.location.href = "https://host.wono.co/content-and-copyright";
    }
  };

  const { data: reviews = [], isPending: isReviewsLoading } = useQuery({
    queryKey: [
      isEvent ? "approvedEventReviews" : "approvedPlaceReviews",
      reviewTargetId,
    ],
    queryFn: async () => {
      const response = await axios.get(reviewEndpoint, {
        params: { [reviewIdParam]: reviewTargetId },
      });

      return Array.isArray(response.data?.data) ? response.data.data : [];
    },
    enabled: isReviewEnabled && !!reviewTargetId,
    refetchOnWindowFocus: false,
  });

  const {
    handleSubmit: handleSubmitReview,
    control: reviewControl,
    reset: resetReview,
    formState: { errors: reviewErrors },
  } = useForm({
    defaultValues: {
      starCount: 5,
      description: "",
    },
    mode: "onChange",
  });

  const handleWriteReviewClick = () => {
    if (!userId) {
      redirectToLogin();
      return;
    }

    setIsAddReviewOpen(true);
  };

  const { mutate: submitReview, isPending: isSubmittingReview } = useMutation({
    mutationKey: [
      isEvent ? "submitEventReview" : "submitPlaceReview",
      reviewTargetId,
    ],
    mutationFn: async (data) => {
      const response = await axiosPrivate.post(reviewEndpoint, {
        [reviewIdParam]: reviewTargetId,
        name: reviewerName || auth?.user?.name || "Anonymous",
        starCount: Number(data.starCount),
        description: data.description?.trim(),
      });

      return response.data;
    },
    onSuccess: () => {
      showSuccessAlert(
        "Your review has been sent to the WoNo team for approval. It will appear here once approved.",
        {
          title: "Review Submitted!",
          timer: 4500,
        },
      );
      resetReview();
      setIsAddReviewOpen(false);
    },
    onError: (error) => {
      showErrorAlert(
        error?.response?.data?.message || "Unable to submit review.",
      );
    },
  });

  const ratedReviews = reviews.filter((review) => {
    const rating = Number(review.starCount);
    return Number.isFinite(rating) && rating >= 1 && rating <= 5;
  });
  const averageRating = ratedReviews.length
    ? Number((ratedReviews.reduce((sum, review) => sum + Number(review.starCount), 0) / ratedReviews.length).toFixed(1))
    : null;
  const placeMapLocations = hasMapCoordinates
    ? [
        {
          id: item.id || placeId,
          lat: mapLatitude,
          lng: mapLongitude,
          name: item.title,
          location: item.region || item.location || item.address,
          ratings: item.meta,
          image: item.image,
          googleMap: item.googleMapsLink,
        },
      ]
    : [];

  const startPlaceDetailGuide = useCallback(() => {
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
        selector: '[data-tour="detail-breadcrumb"]',
        popover: {
          title: "Breadcrumb navigation",
          description:
            "Use this path to jump back to the selected region, destination, or listing category.",
          side: "bottom",
          align: "start",
        },
      },
      {
        selector: '[data-tour="detail-meta-section"]',
        popover: {
          title: "Place details",
          description:
            "This section summarizes the place type, rating, and destination area.",
          side: "top",
          align: "center",
        },
      },
      {
        selector: '[data-tour="place-write-review"]',
        popover: {
          title: "Write a review",
          description:
            "Share your experience and help other nomads understand this place.",
          side: "bottom",
          align: "center",
        },
      },
      {
        selector: '[data-tour="place-map-section"]',
        popover: {
          title: "Map location",
          description:
            "Use this map to see where the place is located before visiting.",
          side: "top",
          align: "center",
        },
      },
      {
        selector: '[data-tour="place-get-direction"]',
        popover: {
          title: "Get directions",
          description:
            "Open this place in Google Maps for directions and route planning.",
          side: "left",
          align: "center",
        },
      },
      // Disclaimer guide hidden for now. Uncomment when needed again.
      // {
      //   selector: DETAIL_DISCLAIMER_TOUR_SELECTOR,
      //   popover: {
      //     title: "Content disclaimer",
      //     description:
      //       "This explains how WONO uses public information and links to the full content and copyright policy.",
      //     side: "top",
      //     align: "center",
      //   },
      // },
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
      guideSeenKey: PLACE_DETAIL_GUIDE_SEEN_KEY,
    });

    guide?.drive();
  }, []);

  const startEventDetailGuide = useCallback(() => {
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
        selector: '[data-tour="detail-breadcrumb"]',
        popover: {
          title: "Breadcrumb navigation",
          description:
            "Use this path to jump back to the selected region, destination, or event category.",
          side: "bottom",
          align: "start",
        },
      },
      {
        selector: '[data-tour="detail-meta-section"]',
        popover: {
          title: "Event details",
          description:
            "This section summarizes the event category, month, and venue information.",
          side: "top",
          align: "center",
        },
      },
      {
        selector: '[data-tour="event-write-review"]',
        popover: {
          title: "Write a review",
          description:
            "Share your experience after attending so other nomads can learn from it.",
          side: "bottom",
          align: "center",
        },
      },
      // Disclaimer guide hidden for now. Uncomment when needed again.
      // {
      //   selector: DETAIL_DISCLAIMER_TOUR_SELECTOR,
      //   popover: {
      //     title: "Content disclaimer",
      //     description:
      //       "This explains how WONO uses public information and links to the full content and copyright policy.",
      //     side: "top",
      //     align: "center",
      //   },
      // },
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
      guideSeenKey: EVENT_DETAIL_GUIDE_SEEN_KEY,
    });

    guide?.drive();
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      ARE_GUIDES_TEMPORARILY_DISABLED ||
      type !== "place" ||
      !item?.id ||
      hasAutoStartedPlaceDetailGuideRef.current ||
      window.localStorage.getItem(PLACE_DETAIL_GUIDE_SEEN_KEY) === "1"
    ) {
      return undefined;
    }

    hasAutoStartedPlaceDetailGuideRef.current = true;

    const guideDelay = window.setTimeout(() => {
      startPlaceDetailGuide();
    }, 700);

    return () => {
      window.clearTimeout(guideDelay);
    };
  }, [item?.id, startPlaceDetailGuide, type]);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      ARE_GUIDES_TEMPORARILY_DISABLED ||
      type !== "event" ||
      !item?.id ||
      hasAutoStartedEventDetailGuideRef.current ||
      window.localStorage.getItem(EVENT_DETAIL_GUIDE_SEEN_KEY) === "1"
    ) {
      return undefined;
    }

    hasAutoStartedEventDetailGuideRef.current = true;

    const guideDelay = window.setTimeout(() => {
      startEventDetailGuide();
    }, 700);

    return () => {
      window.clearTimeout(guideDelay);
    };
  }, [item?.id, startEventDetailGuide, type]);

  return (
    <main className="mx-auto w-full max-w-[80rem] lg:max-w-none px-4 pb-8 lg:px-0">
      {(eventDetails || placeDetails) && (
        <Seo
          image={item.image}
          details={{
            title: `${item.title}${relatedDestination ? `, ${relatedDestination}` : ""} | WONO`,
            description: normalizeDetailText(
              item.description ||
                `${item.title} in ${item.location || relatedDestination}: details, location and reviews on WONO.`,
            )
              .replace(/\s+/g, " ")
              .slice(0, 155),
            link: `https://wono.co/${isEvent ? "events" : "places"}/${item.id}`,
          }}
        />
      )}
      {type === "place" ? (
        <>
          <Motion.header
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: "easeOut" }}
            className="relative isolate min-h-[25rem] overflow-hidden rounded-[1.5rem] bg-slate-950 sm:min-h-[29rem]"
          >
            <img
              src={item.image}
              alt={item.title}
              className="absolute inset-0 h-full w-full cursor-zoom-in object-cover transition duration-700 hover:scale-[1.02]"
              onClick={() => handleImageOpen(item.image)}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/55 to-slate-950/10" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-slate-950/25" />

            {!isPreview && (
              <div className="absolute right-3 top-5 z-10 flex items-start gap-3 sm:right-8 sm:top-7 sm:gap-4 lg:right-10">
                {item._id && (
                  <div className="flex flex-col items-center gap-1">
                    <div className="rounded-full transition hover:scale-110 [&:hover_button]:!border-red-300 [&:hover_button]:!bg-red-50 [&:hover_svg]:!text-[#ff5757]">
                      <ContentLikeButton item={item} kind={type} variant="detail" onLiked={setLikeCount} />
                    </div>
                    <span className="text-xs font-semibold text-white drop-shadow">{formatCount(likeCount)}</span>
                  </div>
                )}
                {item._id && (
                  <div className="rounded-full transition hover:scale-110 [&:hover_button]:!border-primary-blue [&:hover_button]:!bg-primary-blue [&:hover_svg]:!text-white">
                    <ContentSaveButton item={item} kind={type} variant="detail" />
                  </div>
                )}
                <div className="rounded-full transition hover:scale-110 [&:hover_button]:!border-primary-blue [&:hover_button]:!bg-primary-blue [&:hover_svg]:!text-white">
                  <ContentShareButton
                    title={item.title}
                    url={window.location.href}
                    kind={type}
                    contentId={item._id}
                  />
                </div>
              </div>
            )}

            <div className="relative flex min-h-[25rem] max-w-4xl flex-col justify-end px-6 py-8 text-white sm:min-h-[29rem] sm:px-10 sm:py-10 lg:px-12">
              <h1 className="max-w-[20ch] text-balance text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl lg:text-6xl">
                {item.title}
              </h1>
              <p className="mt-4 flex max-w-2xl items-start gap-2 text-sm leading-6 text-white/85 sm:text-base">
                <MapPin className="mt-0.5 shrink-0" size={18} />
                <span>{item.address || item.location}</span>
              </p>
              <div data-tour="detail-meta-section" className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/90">
                {item.category && <span className="font-semibold">{item.category}</span>}
                {item.meta && (
                  <span className="inline-flex items-center gap-1.5">
                    <Star size={16} fill="currentColor" /> {item.meta}
                  </span>
                )}
                {item.region && <span>{item.region}</span>}
              </div>
            </div>
          </Motion.header>

          <div className="mt-9 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start 2xl:grid-cols-[minmax(0,1fr)_28rem] 2xl:gap-20">
            <section className="min-w-0 border-b border-slate-200 pb-10 lg:border-b-0 lg:pb-0">
              <h2 className="text-2xl font-bold tracking-[-0.02em] text-black sm:text-3xl">
                About this place
              </h2>
              <p className="mt-5 whitespace-pre-line text-[0.875rem] leading-8 text-black/75">
                {normalizeDetailText(item.description) ||
                  `Visitor information for ${item.title} is being prepared.`}
              </p>
            </section>

            <aside className="lg:sticky lg:top-24">
              <div className="border-y border-slate-200 py-6">
                <h2 className="text-xl font-bold leading-tight text-black">
                  More places to visit in {relatedDestination || "this destination"}
                </h2>
                <div className="mt-5 divide-y divide-slate-200">
                  {relatedDestinationItems.map((relatedItem) => (
                    <RelatedDestinationCard
                      key={relatedItem.id}
                      item={relatedItem}
                      type="place"
                      onClick={handleRelatedDestinationClick}
                    />
                  ))}
                </div>
                <a
                  data-tour="place-get-direction"
                  href={placeDirectionHref}
                  target="_blank"
                  rel="noreferrer"
                  className="group mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary-blue px-5 py-3 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-primary-blue/40 focus:ring-offset-2"
                >
                  Get directions
                  <ArrowUpRight size={17} className="transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>
              </div>
            </aside>
          </div>
        </>
      ) : (
      <>
        <Motion.header
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: "easeOut" }}
          className="relative isolate min-h-[25rem] overflow-hidden rounded-[1.5rem] bg-slate-950 sm:min-h-[29rem]"
        >
          <img
            src={item.image}
            alt={item.title}
            className="absolute inset-0 h-full w-full cursor-zoom-in object-cover transition duration-700 hover:scale-[1.02]"
            onClick={() => handleImageOpen(item.image)}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/55 to-slate-950/10" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-slate-950/25" />

          {!isPreview && (
            <div className="absolute right-3 top-5 z-10 flex items-start gap-3 sm:right-8 sm:top-7 sm:gap-4 lg:right-10">
              {item._id && (
                <div className="flex flex-col items-center gap-1">
                  <div className="rounded-full transition hover:scale-110 [&:hover_button]:!border-red-300 [&:hover_button]:!bg-red-50 [&:hover_svg]:!text-[#ff5757]">
                    <ContentLikeButton item={item} kind={type} variant="detail" onLiked={setLikeCount} />
                  </div>
                  <span className="text-xs font-semibold text-white drop-shadow">{formatCount(likeCount)}</span>
                </div>
              )}
              {item._id && (
                <div className="rounded-full transition hover:scale-110 [&:hover_button]:!border-primary-blue [&:hover_button]:!bg-primary-blue [&:hover_svg]:!text-white">
                  <ContentSaveButton item={item} kind={type} variant="detail" />
                </div>
              )}
              <div className="rounded-full transition hover:scale-110 [&:hover_button]:!border-primary-blue [&:hover_button]:!bg-primary-blue [&:hover_svg]:!text-white">
                <ContentShareButton
                  title={item.title}
                  url={window.location.href}
                  kind={type}
                  contentId={item._id}
                />
              </div>
            </div>
          )}

          <div className="relative flex min-h-[25rem] max-w-4xl flex-col justify-end px-6 py-8 text-white sm:min-h-[29rem] sm:px-10 sm:py-10 lg:px-12">
            <h1 className="max-w-[20ch] text-balance text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl lg:text-6xl">
              {item.title}
            </h1>
            <p className="mt-4 flex items-start gap-2 text-sm leading-6 text-white/85 sm:text-base">
              <MapPin className="mt-0.5 shrink-0" size={18} />
              <span>{item.location}</span>
            </p>
            <div data-tour="detail-meta-section" className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/90">
              {item.meta && (
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <CalendarDays size={16} /> {item.meta}
                </span>
              )}
              {item.category && <span>{item.category}</span>}
              {item.destination && <span>{item.destination}</span>}
            </div>
          </div>
        </Motion.header>

        <div className="mt-9 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start 2xl:grid-cols-[minmax(0,1fr)_28rem] 2xl:gap-20">
          <section className="min-w-0 border-b border-slate-200 pb-10 lg:border-b-0 lg:pb-0">
            <h2 className="text-2xl font-bold tracking-[-0.02em] text-black sm:text-3xl">
              About this event
            </h2>
            <p className="mt-5 whitespace-pre-line text-[0.875rem] leading-8 text-black/75">
              {normalizeDetailText(item.description) ||
                `Event information for ${item.title} is being prepared.`}
            </p>
          </section>

          <aside className="lg:sticky lg:top-24">
            <div className="border-y border-slate-200 py-6">
              <h2 className="text-xl font-bold leading-tight text-black">
                More events to explore in {relatedDestination || "this destination"}
              </h2>
              <div className="mt-5 divide-y divide-slate-200">
                {relatedDestinationItems.map((relatedItem) => (
                  <RelatedDestinationCard
                    key={relatedItem.id}
                    item={relatedItem}
                    type="event"
                    onClick={handleRelatedDestinationClick}
                  />
                ))}
              </div>
            </div>
          </aside>
        </div>
      </>
      )}

      {isReviewEnabled && (
        <section className="mt-12 flex w-full flex-col gap-8 border-t border-slate-200 pb-8 pt-10">
          <div>
            <h2 className="text-2xl font-bold tracking-[-0.02em] text-black sm:text-3xl">
              {isEvent ? "What attendees say" : "What visitors say"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-black/60">
              First-hand experiences from the WoNo community.
            </p>
          </div>
          {averageRating !== null && (
            <div className="mx-auto flex max-w-4xl flex-col items-center justify-center px-8 py-2 text-center">
              <div className="mt-5 text-4xl font-medium md:text-6xl lg:text-main-header">
                <LeafRatings ratings={averageRating} align="items-start" />
              </div>
              <p className="text-subtitle my-4 font-medium">Guest Favorite</p>
              <span className="text-content text-center">
                This {isEvent ? "event" : "place"} is a guest favourite based on <br /> ratings, reviews and reliability
              </span>
            </div>
          )}
          <div className="flex overflow-x-auto gap-6 px-0 scrollbar-hide snap-x snap-mandatory pb-4 w-full items-center">
            {isReviewsLoading ? (
              <p role="status" className="w-full text-sm text-gray-500 text-center">
                Loading reviews...
              </p>
            ) : reviews.length === 0 ? (
              <div className="flex h-36 w-full items-center justify-center rounded-2xl bg-slate-50 p-6 text-center text-sm text-black/55">
                No reviews yet. Share your experience to help other nomads {isEvent ? "understand this event" : "plan their visit"}.
              </div>
            ) : (
              reviews.map((review) => (
                <div key={review._id} className="w-full md:w-[calc((100%-3rem)/3)] flex-shrink-0 snap-center h-full">
                  <ReviewCard
                    review={review}
                    handleClick={() => setSelectedReview(review)}
                    reviewTextClassName="h-[60px]"
                  />
                </div>
              ))
            )}
          </div>
          <div className="flex justify-center">
            <button
              type="button"
              data-tour={isEvent ? "event-write-review" : "place-write-review"}
              onClick={handleWriteReviewClick}
              className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-primary-blue px-6 py-3 text-content leading-5 text-primary shadow-lg transition-colors hover:bg-secondary-light focus:outline-none focus:ring-2 focus:ring-primary-blue/30 focus:ring-offset-2 md:w-3/4 lg:w-auto lg:shadow-none"
            >
              WRITE A REVIEW
            </button>
          </div>
        </section>
      )}

      <MuiModal open={!!selectedReview} onClose={() => setSelectedReview(null)} title="Review">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary-blue flex items-center justify-center text-white font-semibold text-lg uppercase">
              {getInitials(selectedReview?.name) || "A"}
            </div>
            <p className="font-semibold text-base">{selectedReview?.name}</p>
          </div>
          <div className="flex items-center gap-1 text-black text-sm">{renderStars(selectedReview?.starCount || 0)}</div>
          <p className="text-gray-800 text-sm whitespace-pre-line leading-relaxed">{selectedReview?.description}</p>
        </div>
      </MuiModal>

      {hasMapCoordinates && (
        <section
          data-tour="place-map-section"
          className="mt-8 w-full border-t border-slate-200 pt-10"
        >
          <div className="mb-6">
            <div>
              <h2 className="text-2xl font-bold tracking-[-0.02em] text-black sm:text-3xl">Where you'll be</h2>
              <p className="mt-2 text-sm leading-6 text-black/60">{item.address || item.location}</p>
            </div>
          </div>
          <div className="h-[26rem] w-full overflow-hidden rounded-2xl bg-slate-100 sm:h-[32rem]">
            {placeMapEmbedUrl ? (
              <iframe
                title={item.title || "Map location"}
                src={placeMapEmbedUrl}
                className="h-full w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            ) : (
              <Map
                locations={placeMapLocations}
                disableNavigation
                disableTwoFingerScroll
              />
            )}
          </div>
        </section>
      )}

      {!isRestaurant && (
        <section className="my-5 overflow-hidden rounded-[1.5rem] bg-primary-blue px-6 py-8 text-white sm:px-9 sm:py-10">
          <div className="flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 lg:max-w-xl">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15">
                  <PenLine size={21} />
                </span>
                <h2 className="text-xl font-bold sm:text-title">
                  Your perspective belongs here.
                </h2>
              </div>
              <p className="mt-3 leading-7 text-white/80">
                Share a local insight, remote-work lesson, or destination story with nomads around the world.
              </p>
            </div>
            <Link
              to="/become-a-contributor"
              className="group inline-flex w-fit shrink-0 items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-primary-blue transition hover:-translate-y-0.5 hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-white/50"
            >
              Become a contributor
              <ArrowRight size={17} className="transition group-hover:translate-x-1" />
            </Link>
          </div>
        </section>
      )}

      <div
        data-tour="detail-disclaimer-section"
        className="mt-5 text-[0.5rem] leading-relaxed text-gray-500"
      >
        <p className="mb-2">
          <b>Source:</b> All above content, images and details are placeholder
          content for the supplied mockup and will be replaced with verified
          publicly available information.
        </p>
        <p className="mb-2">
          <b>Content and Copyright Disclaimer:</b> WoNo is a nomad services and
          informational platform that aggregates and presents publicly available
          information about co-working spaces, co-living spaces, serviced
          apartments, hostels, workation spaces, meeting rooms, working cafes
          and related lifestyle or travel services. All such information
          displayed on its platform, including images, brand names, or
          descriptions is shared solely for informational and reference purposes
          to help nomads/users discover and compare global nomad-friendly
          information and services on its central platform.
        </p>
        <p className="mb-2">
          WoNo does not claim ownership of any third-party logos, images,
          descriptions, or business information displayed on the platform. All
          trademarks, brand names, and intellectual property remain the
          exclusive property of their respective owners and platforms. The
          inclusion of third-party information does not imply endorsement,
          partnership, or affiliation unless explicitly stated.
        </p>
        <p className="mb-2">
          The content featured from other websites and platforms on WoNo is not
          used for direct monetization, resale, or advertising gain. WoNo's
          purpose is to inform and connect digital nomads and remote working
          professionals by curating publicly available data in a transparent,
          good-faith manner for the ease of its users and to support and grow
          the businesses who are providing these services with intent to grow
          them and the ecosystem.
        </p>
        <p className="mt-2">
          Read the entire{" "}
          <span
            className="underline text-primary-blue cursor-pointer"
            onClick={goToHostsContentCopyright}
          >
            Content and Copyright
          </span>{" "}
          by clicking the link in our website footer.
        </p>
      </div>

      {activeImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black p-4"
          onClick={handleImageClose}
        >
          <div
            className="relative max-h-full max-w-5xl"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="absolute -right-3 -top-3 rounded-full bg-white px-2 py-1 text-sm font-semibold text-gray-700 shadow"
              onClick={handleImageClose}
              aria-label="Close image preview"
            >
              x
            </button>
            <img
              src={activeImage}
              alt="Expanded content"
              className="max-h-[85vh] w-full rounded-lg object-contain shadow-xl"
            />
          </div>
        </div>
      )}

      <MuiModal
        open={isAddReviewOpen}
        onClose={() => setIsAddReviewOpen(false)}
        title={item.title || "Add a review"}
      >
        <form
          onSubmit={handleSubmitReview((data) => submitReview(data))}
          className="grid grid-cols-1 gap-6"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary-blue text-2xl font-semibold uppercase text-white">
              {(reviewerName || auth?.user?.name || "U")
                .split(" ")
                .map((name) => name[0])
                .join("")
                .slice(0, 2)}
            </div>
            <p className="text-card-title font-semibold text-gray-900">
              {reviewerName || auth?.user?.name || "Unknown User"}
            </p>
          </div>

          <Controller
            name="starCount"
            control={reviewControl}
            rules={{
              required: "Star rating is required",
              min: { value: 1, message: "Minimum rating is 1" },
              max: { value: 5, message: "Maximum rating is 5" },
            }}
            render={({ field }) => (
              <div>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <button
                      key={rating}
                      type="button"
                      onClick={() => field.onChange(rating)}
                      className="transition-transform hover:scale-105"
                      aria-label={`Rate ${rating} star`}
                    >
                      {rating <= field.value ? (
                        <AiFillStar size={56} className="text-yellow-400" />
                      ) : (
                        <AiOutlineStar size={56} className="text-gray-300" />
                      )}
                    </button>
                  ))}
                </div>
                {reviewErrors?.starCount?.message ? (
                  <p className="mt-1 text-xs text-red-600">
                    {reviewErrors.starCount.message}
                  </p>
                ) : null}
              </div>
            )}
          />

          <Controller
            name="description"
            control={reviewControl}
            rules={{
              required: "Review details are required",
              validate: { noOnlyWhitespace },
            }}
            render={({ field }) => (
              <TextField
                {...field}
                placeholder={`Share details of your own experience at this ${
                  isEvent ? "event" : "place"
                }`}
                fullWidth
                variant="standard"
                size="small"
                multiline
                minRows={3}
                error={!!reviewErrors?.description}
                helperText={reviewErrors?.description?.message}
              />
            )}
          />

          <div className="flex justify-center">
            <SecondaryButton
              title="Submit Review"
              type="submit"
              externalStyles="mt-4"
              disabled={isSubmittingReview}
              isLoading={isSubmittingReview}
            />
          </div>
        </form>
      </MuiModal>
    </main>
  );
};

export default AiDestinationDetail;
