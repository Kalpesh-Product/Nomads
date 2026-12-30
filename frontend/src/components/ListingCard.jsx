import { useEffect, useRef, useState } from "react";
import {
  AiFillHeart,
  AiFillStar,
  AiOutlineHeart,
} from "react-icons/ai";
import { BsBookmarkFill, BsBookmark } from "react-icons/bs";
import { MdVerified } from "react-icons/md";
import Swal from "sweetalert2";
import { Link } from "react-router-dom";

import useLoginRedirect from "../hooks/useLoginRedirect";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import useAxiosPrivate from "../hooks/useAxiosPrivate";

import useAuth from "../hooks/useAuth";
import { showErrorAlert } from "../utils/alerts";
import CardImage from "./CardImage";
import formatCount from "../utils/formatCount";
import { buildListingPath } from "../utils/listingSeo";
import RemoveFavoriteIcon from "./RemoveFavoriteIcon";

const ListingCard = ({
  item,
  handleNavigation,
  showVertical = true,
  imageOverlayLabel,
  showRemoveFavoriteIcon = false,
  removeFavoriteType = "save",
}) => {
  const isLikeRemoveMode = removeFavoriteType === "like";
  const redirectToLogin = useLoginRedirect();
  const [favorites, setFavorites] = useState([]);
  // Track initial liked state per card
  const [isInitiallyLiked, setIsInitiallyLiked] = useState(
    item?.isLiked || false,
  );
  const [saves, setSaves] = useState([]);
  const [isInitiallySaved, setIsInitiallySaved] = useState(
    item?.isSaved || false,
  );
  const [likeCount, setLikeCount] = useState(item?.likeCount || 0);
  const [isLikePopping, setIsLikePopping] = useState(false);
  const [isSavePopping, setIsSavePopping] = useState(false);
  const [showLikeBurst, setShowLikeBurst] = useState(false);
  const tapTimerRef = useRef(null);
  useEffect(() => {
    setLikeCount(item?.likeCount || 0);
  }, [item?._id, item?.likeCount]);
  useEffect(() => {
    setIsInitiallyLiked(item?.isLiked || false);
  }, [item?._id, item?.isLiked]);
  useEffect(() => {
    setIsInitiallySaved(item?.isSaved || false);
  }, [item?._id, item?.isSaved]);

  const { auth } = useAuth();
  const user = auth?.user || {};
  const userId = auth?.user?._id || auth?.user?.id;

  const axiosPrivate = useAxiosPrivate();
  const queryClient = useQueryClient();

  const { mutate: likeListing } = useMutation({
    mutationFn: async ({ listingId, isLiked, userId }) => {
      const { data } = await axiosPrivate.patch(`/user/like`, {
        listingId,
        isLiked,
        userId,
      });
      return data;
    },
    onSuccess: (data) => {
      // toast.success(data?.message || "Updated successfully");
      // ✅ Update local favorites immediately for better UX
      setFavorites(data.likes || []);
      setLikeCount(data.likeCount ?? 0);
      queryClient.invalidateQueries({ queryKey: ["userLikes", userId] });
    },
    onError: (err) => {
      showErrorAlert(err.response?.data?.message || "Something went wrong");
    },
  });

  const toggleFavorite = async (id) => {
    if (!userId) {
      // toast.error("You need to login to access this feature");
      redirectToLogin();
      return;
    }

    // Determine the current like state based on both backend and local data
    const isCurrentlyLiked = favorites.includes(id) || isInitiallyLiked;
    const newLikedState = !isCurrentlyLiked; // what we’re switching to

    if (showRemoveFavoriteIcon && isLikeRemoveMode && isCurrentlyLiked) {
      const result = await Swal.fire({
        title: "Remove from liked?",
        text: "Are you sure you want to remove this liked listing?",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Yes, remove it",
        cancelButtonText: "Cancel",
        confirmButtonColor: "#111827",
      });

      if (!result.isConfirmed) {
        return;
      }
    }

    // Optimistically update UI
    if (newLikedState) {
      setIsLikePopping(true);
      setFavorites((prev) => [...prev, id]);
    } else {
      setFavorites((prev) => prev.filter((fav) => fav !== id));
    }

    // Sync both trackers
    setIsInitiallyLiked(newLikedState);

    if (newLikedState) {
      setShowLikeBurst(true);
      setTimeout(() => setShowLikeBurst(false), 900);
    }

    // Trigger backend
    likeListing({ listingId: id, isLiked: newLikedState, userId });
  };

  const { mutate: saveListing } = useMutation({
    mutationFn: async ({ listingId, isSaved, userId }) => {
      const { data } = await axiosPrivate.patch(`/user/save`, {
        listingId,
        isSaved,
        userId,
      });
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["userSaves", userId] });
    },
    onError: (err) => {
      showErrorAlert(err.response?.data?.message || "Something went wrong");
    },
  });

  const toggleSaved = async (id) => {
    if (!userId) {
      redirectToLogin();
      return;
    }

    const isCurrentlySaved = saves.includes(id) || isInitiallySaved;
    const newSavedState = !isCurrentlySaved;

    if (showRemoveFavoriteIcon && !isLikeRemoveMode && isCurrentlySaved) {
      const result = await Swal.fire({
        title: "Remove from saved?",
        text: "Are you sure you want to remove this saved listing?",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Yes, remove it",
        cancelButtonText: "Cancel",
        confirmButtonColor: "#111827",
      });

      if (!result.isConfirmed) {
        return;
      }
    }

    if (newSavedState) {
      setIsSavePopping(true);
      setSaves((prev) => [...prev, id]);
    } else {
      setSaves((prev) => prev.filter((saved) => saved !== id));
    }

    setIsInitiallySaved(newSavedState);
    saveListing({ listingId: id, isSaved: newSavedState, userId });
  };

  // Instagram-style double-tap-to-like on the image, without breaking the
  // normal single-tap-to-open navigation.
  const handleImageClick = (e) => {
    e.stopPropagation();
    if (tapTimerRef.current) {
      clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
      const isCurrentlyLiked = favorites.includes(item._id) || isInitiallyLiked;
      if (!isCurrentlyLiked) {
        toggleFavorite(item._id);
      }
      setShowLikeBurst(true);
      setTimeout(() => setShowLikeBurst(false), 900);
    } else {
      tapTimerRef.current = setTimeout(() => {
        tapTimerRef.current = null;
        handleNavigation?.();
      }, 250);
    }
  };

  useEffect(() => {
    if (!user?._id) return;

    axiosPrivate.get(`/user/likes/${user._id}`).then((res) => {
      const likedIds = res.data?.map((item) => item._id) || [];
      setFavorites(likedIds);
    });

    axiosPrivate.get(`/user/saves/${user._id}`).then((res) => {
      const savedIds = res.data?.map((item) => item._id) || [];
      setSaves(savedIds);
    });
  }, [axiosPrivate, user?._id]);

  // useEffect(() => {
  //   if (!user?._id) return;
  //   const fetchLikes = async () => {
  //     try {
  //       const res = await axiosPrivate.get(`/api/user/likes/${user._id}`);
  //       const likedIds = res.data?.map((item) => item._id) || [];
  //       setFavorites(likedIds);
  //     } catch (err) {
  //       console.error("Failed to load liked listings:", err);
  //     }
  //   };
  //   fetchLikes();
  // }, [user?._id]);

  const thumbnailImage = item?.images?.[0]?.url;

  const typeMap = {
    coworking: "Co-Working",
    meetingroom: "Meetings",
    privatestay: "Private Stay",
    hostel: "Hostel",
    coliving: "Coliving",
    cafe: "Cafe",
  };

  const displayType =
    typeMap[item.companyType?.toLowerCase()] || item.companyType;
  const companyTitle = item?.companyTitle?.trim();
  const hasPlaceholderTitle = companyTitle?.toLowerCase() === "title";
  const listingName =
    companyTitle && !hasPlaceholderTitle
      ? companyTitle
      : item?.companyName || "Title";

  return (
    <div
      onClick={handleNavigation}
      // className="flex flex-col gap-2 h-56 w-[95%] bg-white  rounded-lg  transition-all cursor-pointer">
      className="flex flex-col gap-2 w-full bg-white rounded-lg transition-all cursor-pointer"
    >
      {/* <div className="h-full w-full overflow-hidden rounded-3xl border-2 relative"> */}
      <div
        className="w-full aspect-square overflow-hidden rounded-3xl relative"
        onClick={handleImageClick}
      >
        <CardImage
          useCardCopy={false}
          src={
            thumbnailImage ||
            "https://biznest.co.in/assets/img/projects/subscription/Managed%20Workspace.webp"
          }
          alt={listingName}
          draggable={false}
          wrapperClassName="h-full w-full transition-transform hover:scale-105"
          className="prevent-image-download w-full h-full object-cover"
          loading="lazy"
        />

        {showLikeBurst && (
          <AiFillHeart
            className="like-burst pointer-events-none absolute inset-0 m-auto text-[#ff5757] drop-shadow-[0_2px_8px_rgba(255,87,87,0.45)]"
            size={72}
          />
        )}

        {imageOverlayLabel && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="bg-black/55 text-white text-sm font-medium px-3 py-1 rounded-full">
              {imageOverlayLabel}
            </span>
          </div>
        )}
        <button
          type="button"
          className="absolute left-2 top-2 z-10 inline-flex h-6 w-6 cursor-pointer items-center justify-center p-0"
          aria-label={
            showRemoveFavoriteIcon
              ? isLikeRemoveMode
                ? "Remove from liked"
                : "Remove from saved"
              : "Toggle saved"
          }
          onClick={(e) => {
            e.stopPropagation();
            if (isLikeRemoveMode) {
              toggleFavorite(item._id);
            } else {
              toggleSaved(item._id);
            }
          }}
        >
          {showRemoveFavoriteIcon ? (
            <RemoveFavoriteIcon />
          ) : (
            <span
              className={isSavePopping ? "like-pop relative block h-[20px] w-[21px]" : "relative block h-[20px] w-[21px]"}
              onAnimationEnd={() => setIsSavePopping(false)}
            >
              {saves.includes(item._id) || isInitiallySaved ? (
                <BsBookmarkFill className="absolute inset-0 text-primary-blue" size={18} />
              ) : (
                <>
                  <BsBookmarkFill className="absolute inset-0 text-[#E6E6E6]" size={18} />
                  <BsBookmark className="absolute inset-0 text-[#000]" size={18} />
                </>
              )}
            </span>
          )}
        </button>
        <div className="absolute top-2 right-2 pb-4 w-full h-full pl-0 pointer-events-none">
          <div className="flex flex-col items-end h-full justify-between">
            {showVertical && (
              <div className="bg-white rounded-lg px-2">
                <span className="font-normal text-xs leading-normal">
                  {/* {item.companyType || "Test"} */}
                  {displayType}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="h-[25%] flex flex-col gap-1 pl-4 pr-1">
        <div className="flex w-full justify-between items-center gap-2">
          <div className="flex items-center gap-1 min-w-0">
            <p
              className="text-xs md:text-sm font-semibold truncate min-w-0"
              title={listingName}
            >
              <Link
                to={buildListingPath(item)}
                className="text-inherit hover:text-inherit"
                onClick={(event) => {
                  // New-tab clicks use the href; plain clicks bubble to the card.
                  if (event.metaKey || event.ctrlKey || event.shiftKey) {
                    event.stopPropagation();
                  } else {
                    event.preventDefault();
                  }
                }}
              >
                {listingName}
              </Link>
            </p>
            {item?.isVerified && (
              <MdVerified
                className="text-[#1d9bf0] shrink-0"
                size={17}
                title="Verified Business"
              />
            )}
          </div>
          <button
            type="button"
            className="flex items-center gap-1 text-gray-600 shrink-0 cursor-pointer rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-blue"
            aria-label={
              favorites.includes(item._id) || isInitiallyLiked
                ? "Unlike listing"
                : "Like listing"
            }
            aria-pressed={favorites.includes(item._id) || isInitiallyLiked}
            onClick={(event) => {
              event.stopPropagation();
              toggleFavorite(item._id);
            }}
          >
            <span
              className={isLikePopping ? "like-pop inline-flex" : "inline-flex"}
              onAnimationEnd={() => setIsLikePopping(false)}
            >
              {favorites.includes(item._id) || isInitiallyLiked ? (
                <AiFillHeart className="text-[#ff5757] md:w-4 md:h-4" size={14} />
              ) : (
                <AiOutlineHeart className="text-gray-500 md:w-4 md:h-4" size={14} />
              )}
            </span>
            <p className="text-xs md:text-sm text-gray-600 font-medium">
              {formatCount(likeCount)}
            </p>
          </button>
        </div>

        <div className="flex w-full justify-between items-center">
          <p
            className="text-xs md:text-sm text-gray-600 font-medium truncate"
            title={`${item.city || "Unknown"}`}
          >
            {`${item.city || "Unknown"}`}
          </p>

          <div className="flex items-center gap-1 text-gray-600">
            <AiFillStar size={14} className="md:w-4 md:h-4" />
            <p className="text-xs md:text-sm text-gray-600 font-medium">
              ({item.ratings || 0})
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ListingCard;
