import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AiFillStar } from "react-icons/ai";
import { FiEdit2, FiTrash2 } from "react-icons/fi";
import Swal from "sweetalert2";
import Container from "../components/Container";
import useAxiosPrivate from "../hooks/useAxiosPrivate";
import useAuth from "../hooks/useAuth";
import ListingCard from "../components/ListingCard";
import MuiModal from "../components/Modal";
import { showSuccessAlert } from "../utils/alerts";

const FALLBACK_IMAGE =
  "https://biznest.co.in/assets/img/projects/subscription/Managed%20Workspace.webp";

const Reviews = ({ fullWidth = false }) => {
  const axiosPrivate = useAxiosPrivate();
  const queryClient = useQueryClient();
  const { auth } = useAuth();
  const [selectedReview, setSelectedReview] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditingReview, setIsEditingReview] = useState(false);
  const [editStarCount, setEditStarCount] = useState(5);
  const [editDescription, setEditDescription] = useState("");
  const [editError, setEditError] = useState("");

  const userId = auth?.user?._id || auth?.user?.id;

  const {
    data: reviews = [],
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["userReviews", userId],
    queryFn: async () => {
      if (!userId) return [];
      const res = await axiosPrivate.get("/review/reviews");
      if (!Array.isArray(res.data?.data)) return [];

      return res.data.data.map((review) => {
        const company = review?.company || {};
        return {
          ...review,
          company: {
            ...company,
            companyTitle:
              company.companyTitle || company.companyName || "Title",
          },
        };
      });
    },
    enabled: !!userId,
    staleTime: 1000 * 60,
  });

  const {
    data: eventReviews = [],
    isLoading: isEventReviewsLoading,
    isError: isEventReviewsError,
    error: eventReviewsError,
  } = useQuery({
    queryKey: ["userEventReviews", userId],
    queryFn: async () => {
      if (!userId) return [];
      const res = await axiosPrivate.get("/event-reviews/my");
      return Array.isArray(res.data?.data) ? res.data.data : [];
    },
    enabled: !!userId,
    staleTime: 1000 * 60,
  });

  const {
    data: placeReviews = [],
    isLoading: isPlaceReviewsLoading,
    isError: isPlaceReviewsError,
    error: placeReviewsError,
  } = useQuery({
    queryKey: ["userPlaceReviews", userId],
    queryFn: async () => {
      if (!userId) return [];
      const res = await axiosPrivate.get("/place-reviews/my");
      return Array.isArray(res.data?.data) ? res.data.data : [];
    },
    enabled: !!userId,
    staleTime: 1000 * 60,
  });

  const {
    data: restaurantReviews = [],
    isLoading: isRestaurantReviewsLoading,
    isError: isRestaurantReviewsError,
    error: restaurantReviewsError,
  } = useQuery({
    queryKey: ["userRestaurantReviews", userId],
    queryFn: async () => {
      if (!userId) return [];
      const res = await axiosPrivate.get("/restaurant-reviews/my");
      return Array.isArray(res.data?.data) ? res.data.data : [];
    },
    enabled: !!userId,
    staleTime: 1000 * 60,
  });

  const reviewedListings = reviews.reduce((acc, review) => {
    const company = review?.company;

    if (!company?._id || acc.some((item) => item._id === company._id)) {
      return acc;
    }

    acc.push({
      ...company,
      review: {
        ...review,
        reviewType: "listing",
      },
    });
    return acc;
  }, []);

  const eventReviewCards = eventReviews.map((review) => {
    const event = review?.event || {};
    const eventName = event.eventName || review.eventName || "Event";

    return {
      ...review,
      event,
      eventName,
      reviewType: "event",
      cardTitle: eventName,
      cardImage: event.mainImage || FALLBACK_IMAGE,
      cardLocation: event.destination || review.state || "Unknown",
      cardType: event.category || "Event",
    };
  });

  const placeReviewCards = placeReviews.map((review) => {
    const place = review?.place || {};
    const placeName = place.placeName || review.placeName || "Place";

    return {
      ...review,
      place,
      placeName,
      reviewType: "place",
      cardTitle: placeName,
      cardImage: place.mainImage || FALLBACK_IMAGE,
      cardLocation:
        place.destination || place.address || review.state || "Unknown",
      cardType: place.category || "Place",
    };
  });

  const restaurantReviewCards = restaurantReviews.map((review) => {
    const restaurant = review?.restaurant || {};
    const restaurantName =
      restaurant.restaurantName ||
      restaurant.businessName ||
      review.businessName ||
      "Restaurant";
    const restaurantImage =
      restaurant.mainImage || restaurant.images?.[0]?.url || FALLBACK_IMAGE;

    return {
      ...review,
      restaurant,
      restaurantName,
      reviewType: "restaurant",
      cardTitle: restaurantName,
      cardImage: restaurantImage,
      cardLocation:
        restaurant.city ||
        restaurant.state ||
        restaurant.country ||
        review.state ||
        "Unknown",
      cardType: restaurant.restaurantType || "Restaurant",
    };
  });

  const formattedReviewDate = useMemo(() => {
    if (!selectedReview?.createdAt) return "";

    const parsedDate = new Date(selectedReview.createdAt);
    if (Number.isNaN(parsedDate.getTime())) return "";

    return parsedDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }, [selectedReview]);

  const updateReviewMutation = useMutation({
    mutationFn: async ({ reviewId, reviewType, starCount, description }) => {
      const endpoint =
        reviewType === "listing"
          ? "/review"
          : reviewType === "place"
            ? "/place-reviews"
            : reviewType === "restaurant"
              ? "/restaurant-reviews"
              : "/event-reviews";
      const reviewPath =
        reviewType === "listing" ? `${reviewId}/edit` : reviewId;
      const res = await axiosPrivate.patch(`${endpoint}/${reviewPath}`, {
        starCount,
        description,
      });
      return res.data;
    },
    onSuccess: (response, variables) => {
      const updatedReview = response?.review;
      const mergedReview = {
        ...selectedReview,
        ...updatedReview,
        event: selectedReview?.event,
        place: selectedReview?.place,
        restaurant: selectedReview?.restaurant,
        company: updatedReview?.company || selectedReview?.company,
        reviewType: selectedReview?.reviewType,
        status: "pending",
      };

      setSelectedReview(mergedReview);
      setIsEditingReview(false);
      setEditError("");
      showSuccessAlert(response?.message || "Review updated successfully");
      queryClient.invalidateQueries({
        queryKey:
          variables.reviewType === "listing"
            ? ["userReviews", userId]
            : variables.reviewType === "place"
              ? ["userPlaceReviews", userId]
              : variables.reviewType === "restaurant"
                ? ["userRestaurantReviews", userId]
                : ["userEventReviews", userId],
      });
    },
    onError: (mutationError) => {
      setEditError(
        mutationError?.response?.data?.message ||
          "Failed to update this review.",
      );
    },
  });

  const openReviewModal = (review) => {
    setSelectedReview(review || null);
    setEditStarCount(review?.starCount || 5);
    setEditDescription(review?.description || "");
    setIsEditingReview(false);
    setEditError("");
    setIsModalOpen(true);
  };

  const closeReviewModal = () => {
    setIsModalOpen(false);
    setSelectedReview(null);
    setIsEditingReview(false);
    setEditError("");
  };
  const reviewStatus = (selectedReview?.status || "pending").toLowerCase();
  const isSelectedReviewEditable = Boolean(
    selectedReview?._id &&
      ["event", "place", "restaurant", "listing"].includes(
        selectedReview?.reviewType,
      ),
  );
  const modalTitle =
    selectedReview?.eventName ||
    selectedReview?.placeName ||
    selectedReview?.restaurantName ||
    selectedReview?.company?.companyName ||
    selectedReview?.company?.companyTitle ||
    "Review";

  const statusBadgeStyles = {
    approved: "bg-green-100 text-green-700 border-green-200",
    rejected: "bg-red-100 text-red-700 border-red-200",
    pending: "bg-yellow-100 text-yellow-700 border-yellow-200",
  };

  const handleStartEdit = () => {
    setEditStarCount(selectedReview?.starCount || 5);
    setEditDescription(selectedReview?.description || "");
    setIsEditingReview(true);
    setEditError("");
  };

  const handleCancelEdit = () => {
    setEditStarCount(selectedReview?.starCount || 5);
    setEditDescription(selectedReview?.description || "");
    setIsEditingReview(false);
    setEditError("");
  };

  const handleSubmitEdit = (event) => {
    event.preventDefault();

    if (!selectedReview?._id) return;

    if (!editDescription.trim()) {
      setEditError("Review details are required.");
      return;
    }

    updateReviewMutation.mutate({
      reviewId: selectedReview._id,
      reviewType: selectedReview.reviewType,
      starCount: editStarCount,
      description: editDescription,
    });
  };

  const deleteReviewMutation = useMutation({
    mutationFn: async ({ reviewId, reviewType }) => {
      const endpoint =
        reviewType === "listing"
          ? "/review"
          : reviewType === "place"
            ? "/place-reviews"
            : reviewType === "restaurant"
              ? "/restaurant-reviews"
              : "/event-reviews";
      const res = await axiosPrivate.delete(`${endpoint}/${reviewId}`);
      return res.data;
    },
    onSuccess: (response, variables) => {
      closeReviewModal();
      showSuccessAlert(response?.message || "Review deleted successfully");
      queryClient.invalidateQueries({
        queryKey:
          variables.reviewType === "listing"
            ? ["userReviews", userId]
            : variables.reviewType === "place"
              ? ["userPlaceReviews", userId]
              : variables.reviewType === "restaurant"
                ? ["userRestaurantReviews", userId]
                : ["userEventReviews", userId],
      });
    },
    onError: (mutationError) => {
      setEditError(
        mutationError?.response?.data?.message ||
          "Failed to delete this review.",
      );
    },
  });

  const handleDeleteReview = async () => {
    if (!selectedReview?._id || !isSelectedReviewEditable) return;

    const result = await Swal.fire({
      title: "Delete review?",
      text: "Are you sure you want to delete this review?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, delete it",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#0BA9EF",
      customClass: {
        confirmButton: "swal2-button--pill",
        cancelButton: "swal2-button--pill",
      },
    });

    if (result.isConfirmed) {
      deleteReviewMutation.mutate({
        reviewId: selectedReview._id,
        reviewType: selectedReview.reviewType,
      });
    }
  };

  const renderDestinationReviewCards = (
    reviewCards,
    isSectionLoading,
    emptyMessage,
  ) => {
    if (isSectionLoading) {
      return <div className="text-center text-gray-500">Loading...</div>;
    }

    if (reviewCards.length === 0) {
      return (
        <div className="text-center text-gray-500 border border-dotted rounded-lg p-6">
          {emptyMessage}
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
        {reviewCards.map((review) => (
          <button
            key={review._id}
            type="button"
            className="flex w-full flex-col gap-2 rounded-lg bg-white text-left transition-all"
            onClick={() => openReviewModal(review)}
          >
            <div className="relative aspect-square w-full overflow-hidden rounded-3xl">
              <img
                src={review.cardImage}
                alt={review.cardTitle}
                className="h-full w-full object-cover transition-all hover:scale-105"
                loading="lazy"
              />
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <span className="rounded-full bg-black/55 px-3 py-1 text-sm font-medium text-white">
                  View Review
                </span>
              </div>
              <div className="pointer-events-none absolute inset-x-2 bottom-2 flex justify-end">
                <div className="rounded-lg bg-white px-2">
                  <span className="text-xs font-normal leading-normal">
                    {review.cardType}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex h-[25%] flex-col gap-1 px-4 pr-1">
              <p
                className="truncate text-xs font-semibold md:text-sm"
                title={review.cardTitle}
              >
                {review.cardTitle}
              </p>
              <div className="flex w-full items-center justify-between">
                <p
                  className="truncate text-xs font-medium text-gray-600 md:text-sm"
                  title={review.cardLocation}
                >
                  {review.cardLocation}
                </p>
                <div className="flex items-center gap-1 text-gray-600">
                  <AiFillStar size={14} className="md:h-4 md:w-4" />
                  <p className="text-xs font-medium text-gray-600 md:text-sm">
                    ({review.starCount || 0})
                  </p>
                </div>
              </div>
            </div>
          </button>
        ))}
      </div>
    );
  };

  if (
    isError ||
    isEventReviewsError ||
    isPlaceReviewsError ||
    isRestaurantReviewsError
  ) {
    return (
      <Container padding={false} className={fullWidth ? "!max-w-none !px-0" : ""}>
        <div className="py-8 min-h-screen text-center text-red-500">
          {error?.response?.data?.message ||
            eventReviewsError?.response?.data?.message ||
            placeReviewsError?.response?.data?.message ||
            restaurantReviewsError?.response?.data?.message ||
            "Failed to load your reviews."}
        </div>
      </Container>
    );
  }

  return (
    <Container padding={false} className={fullWidth ? "!max-w-none !px-0" : ""}>
      <div className={`py-6 min-h-screen bg-white rounded-xl ${fullWidth ? "" : "px-6"}`}>
        <h1 className="text-xl font-semibold mb-6 text-secondary-dark">
          My Reviews - Nomad Listings
        </h1>

        {isLoading ? (
          <div className="text-center text-gray-500">Loading...</div>
        ) : reviewedListings.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
            {reviewedListings.map((item) => (
              <ListingCard
                key={item._id}
                item={item}
                showVertical={true}
                imageOverlayLabel="View Review"
                handleNavigation={() => openReviewModal(item.review)}
              />
            ))}
          </div>
        ) : (
          <div className="text-center text-gray-500 border border-dotted rounded-lg p-6">
            You haven’t reviewed any listings yet.
          </div>
        )}

        <hr className="my-10 border-gray-200" />

        <div>
          <h2 className="text-xl font-semibold mb-6 text-secondary-dark">
            My Reviews - Events
          </h2>

          {renderDestinationReviewCards(
            eventReviewCards,
            isEventReviewsLoading,
            "You haven't reviewed any events yet.",
          )}
        </div>

        <hr className="my-10 border-gray-200" />

        <div>
          <h2 className="text-xl font-semibold mb-6 text-secondary-dark">
            My Reviews - Places
          </h2>

          {renderDestinationReviewCards(
            placeReviewCards,
            isPlaceReviewsLoading,
            "You haven't reviewed any places yet.",
          )}
        </div>

        <hr className="my-10 border-gray-200" />

        <div>
          <h2 className="text-xl font-semibold mb-6 text-secondary-dark">
            My Reviews - Restaurants
          </h2>

          {renderDestinationReviewCards(
            restaurantReviewCards,
            isRestaurantReviewsLoading,
            "You haven't reviewed any restaurants yet.",
          )}
        </div>
      </div>

      <MuiModal
        open={isModalOpen}
        onClose={closeReviewModal}
        title={modalTitle}
      >
        <form
          className="flex flex-col gap-7 pb-1"
          onSubmit={handleSubmitEdit}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary-blue text-2xl font-semibold uppercase text-white sm:h-20 sm:w-20 sm:text-3xl">
                {(selectedReview?.name || "A")
                  .split(" ")
                  .map((namePart) => namePart[0])
                  .join("")
                  .slice(0, 2)}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xl font-semibold text-gray-900 sm:text-2xl">
                  {selectedReview?.name || "Anonymous"}
                </p>
                {formattedReviewDate && (
                  <p className="mt-1 text-sm text-gray-500">
                    {formattedReviewDate}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 self-start sm:self-center">
              {isSelectedReviewEditable && (
                <button
                  type="button"
                  className={`flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    isEditingReview
                      ? "border-sky-200 bg-sky-100 text-sky-700"
                      : "border-gray-200 bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                  onClick={handleStartEdit}
                  disabled={
                    updateReviewMutation.isPending ||
                    deleteReviewMutation.isPending
                  }
                >
                  <FiEdit2 size={13} />
                  Edit
                </button>
              )}
              {isSelectedReviewEditable && (
                <button
                  type="button"
                  className="flex items-center gap-1 rounded-full border border-red-100 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-100 disabled:opacity-60"
                  onClick={handleDeleteReview}
                  disabled={
                    updateReviewMutation.isPending ||
                    deleteReviewMutation.isPending
                  }
                >
                  <FiTrash2 size={13} />
                  {deleteReviewMutation.isPending ? "Deleting..." : "Delete"}
                </button>
              )}
              <span
                className={`text-xs font-medium px-3 py-1.5 rounded-full border capitalize ${
                  statusBadgeStyles[reviewStatus] || statusBadgeStyles.pending
                }`}
              >
                {reviewStatus}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {Array.from({ length: 5 }).map((_, index) => (
              <button
                key={index}
                type="button"
                className={`leading-none transition-transform ${
                  isEditingReview ? "cursor-pointer" : "cursor-default"
                }`}
                onClick={() => {
                  if (isEditingReview) setEditStarCount(index + 1);
                }}
                disabled={
                  !isEditingReview ||
                  updateReviewMutation.isPending ||
                  deleteReviewMutation.isPending
                }
                aria-label={`Set ${index + 1} star rating`}
              >
                <AiFillStar
                  size={48}
                  className={
                    index <
                    (isEditingReview
                      ? editStarCount
                      : selectedReview?.starCount || 0)
                      ? "text-yellow-400"
                      : "text-gray-300"
                  }
                />
              </button>
            ))}
          </div>

          <div className="border-t border-borderGray pt-6">
            {isEditingReview ? (
              <textarea
                className="min-h-32 w-full rounded-lg border border-borderGray px-4 py-3 text-sm leading-relaxed text-gray-800 outline-none focus:border-primary-blue focus:ring-1 focus:ring-primary-blue"
                placeholder="Share details of your own experience at this place"
                value={editDescription}
                onChange={(event) => setEditDescription(event.target.value)}
                disabled={
                  updateReviewMutation.isPending ||
                  deleteReviewMutation.isPending
                }
              />
            ) : (
              <p className="min-h-24 whitespace-pre-line break-words text-sm leading-7 text-gray-700">
                {selectedReview?.description || "No review details available."}
              </p>
            )}
          </div>

          {editError && <p className="text-sm text-red-500">{editError}</p>}

          {isEditingReview && (
            <div className="flex flex-col-reverse gap-3 border-t border-gray-200 pt-6 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="rounded-full border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700"
                onClick={handleCancelEdit}
                disabled={
                  updateReviewMutation.isPending ||
                  deleteReviewMutation.isPending
                }
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-primary-blue px-6 py-2 text-sm font-semibold text-white hover:bg-primary-light disabled:opacity-60"
                disabled={
                  updateReviewMutation.isPending ||
                  deleteReviewMutation.isPending
                }
              >
                {updateReviewMutation.isPending ? "Submitting..." : "Submit"}
              </button>
            </div>
          )}
        </form>
      </MuiModal>
    </Container>
  );
};

export default Reviews;
