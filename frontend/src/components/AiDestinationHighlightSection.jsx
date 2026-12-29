import { useEffect, useRef, useState } from "react";
import useLoginRedirect from "../hooks/useLoginRedirect";
import { AiFillHeart, AiFillStar } from "react-icons/ai";
import CardImage from "./CardImage";
import RevealGrid from "./RevealGrid";
import ContentSaveButton from "./ContentSaveButton";
import ContentLikeButton from "./ContentLikeButton";
import useContentLikes from "../hooks/useContentLikes";
import formatCount from "../utils/formatCount";

const DEFAULT_HIGHLIGHT_IMAGE = "/images/goa-image.jpg";

const normalizeImageUrl = (value) => {
  const url = typeof value === "string" ? value.trim() : "";
  if (!url) return "";

  const normalized = url.toLowerCase();
  const missingValues = new Set([
    "n/a",
    "na",
    "no",
    "none",
    "null",
    "undefined",
    "not available",
    "not present",
    "no image",
    "no images",
    "no logo",
  ]);

  if (missingValues.has(normalized)) return "";

  return url;
};

const getHighlightImage = (image) => {
  if (Array.isArray(image)) {
    const firstImage = image
      .map((item) =>
        typeof item === "string" ? item : item?.url || item?.image || item?.src,
      )
      .map(normalizeImageUrl)
      .find(Boolean);

    return firstImage || DEFAULT_HIGHLIGHT_IMAGE;
  }

  if (image && typeof image === "object") {
    return (
      normalizeImageUrl(image.url || image.image || image.src) ||
      DEFAULT_HIGHLIGHT_IMAGE
    );
  }

  return normalizeImageUrl(image) || DEFAULT_HIGHLIGHT_IMAGE;
};

export const HighlightCard = ({
  item,
  kind,
  onClick,
  showRemoveFavoriteIcon = false,
  removeFavoriteType = "save",
}) => {
  const isLikeRemoveMode = removeFavoriteType === "like";
  const imageSrc = getHighlightImage(item.image);
  const redirectToLogin = useLoginRedirect();
  const isLikeable = ["blog", "news", "place", "event"].includes(kind) && Boolean(item._id);
  const { likes, userId, mutation: likeMutation } = useContentLikes(isLikeable);
  const isLiked = isLikeable && likes.some((like) => like.kind === kind && like.item._id === item._id);
  const [likeCount, setLikeCount] = useState(item.likeCount || 0);
  const [showLikeBurst, setShowLikeBurst] = useState(false);
  const tapTimerRef = useRef(null);
  useEffect(() => {
    setLikeCount(item.likeCount || 0);
  }, [item._id, item.likeCount]);

  const triggerLikeBurst = () => {
    setShowLikeBurst(true);
    setTimeout(() => setShowLikeBurst(false), 900);
  };

  const handleImageClick = (event) => {
    event.stopPropagation();
    if (tapTimerRef.current) {
      clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
      if (isLikeable) {
        if (!userId) return redirectToLogin();
        if (!isLiked) {
          likeMutation.mutate(
            { kind, item, isLiked: true },
            { onSuccess: (data) => setLikeCount(data.likeCount) },
          );
        }
        triggerLikeBurst();
      }
    } else {
      tapTimerRef.current = setTimeout(() => {
        tapTimerRef.current = null;
        onClick(item);
      }, 250);
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onClick(item);
        }
      }}
      onClick={() => onClick(item)}
      className="flex w-full cursor-pointer flex-col gap-2 rounded-lg bg-white text-left transition-transform hover:scale-[1.01]"
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-3xl bg-gray-100" onClick={handleImageClick}>
        <CardImage
          useCardCopy={false}
          src={imageSrc}
          fallbackSrc={DEFAULT_HIGHLIGHT_IMAGE}
          alt={item.title}
          wrapperClassName="h-full w-full transition-transform hover:scale-105"
          className="h-full w-full object-cover"
          loading="lazy"
        />
        {showLikeBurst && (
          <AiFillHeart
            className="like-burst pointer-events-none absolute inset-0 m-auto text-[#ff5757] drop-shadow-[0_2px_8px_rgba(255,87,87,0.45)]"
            size={72}
          />
        )}
        {["blog", "news", "place", "event"].includes(kind) && item._id && (
          <>
            <ContentSaveButton
              item={item}
              kind={kind}
              showRemoveFavoriteIcon={showRemoveFavoriteIcon && !isLikeRemoveMode}
              position={isLikeRemoveMode ? "right" : "left"}
            />
            {isLikeRemoveMode && (
              <ContentLikeButton
                item={item}
                kind={kind}
                showRemoveFavoriteIcon
                position="left"
              />
            )}
          </>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-1 px-4">
        <div className="flex items-center justify-between gap-2">
          <p
            className={`min-w-0 text-xs font-semibold md:text-sm ${
              kind === "blog" || kind === "news" ? "line-clamp-1" : "truncate"
            }`}
            title={item.title}
          >
            {item.title}
          </p>
          {["blog", "news", "place", "event"].includes(kind) && (
            <span className="flex shrink-0 items-center gap-1 text-[12px] font-medium text-gray-500">
              <ContentLikeButton
                item={item}
                kind={kind}
                onLiked={setLikeCount}
                placement="below"
                onLikeBurst={triggerLikeBurst}
              />
              <span>{formatCount(likeCount)}</span>
            </span>
          )}
        </div>
        {(item.location || item.meta) && (
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-gray-600 md:text-sm">
            <span className="truncate">{item.location}</span>
            <span className="flex shrink-0 items-center gap-1">
              {(kind === "place" || kind === "restaurant") && (
                <AiFillStar size={14} />
              )}
              {item.meta}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

const AiDestinationHighlightSection = ({
  title,
  items,
  kind,
  onCardClick,
  onViewMore,
  viewMoreLabel = "View more \u2192",
  sectionRef,
  mobile = false,
}) => {
  if (!items?.length) return null;

  if (mobile) {
    return (
      <div ref={sectionRef} className="mb-6 scroll-mt-24 max-sm:mb-4">
        <h2 className="mb-4 text-lg font-semibold leading-tight text-secondary-dark sm:text-base md:text-subtitle max-sm:mb-2">
          {title}
        </h2>
        <div className="custom-scrollbar-hide flex snap-x snap-mandatory flex-nowrap gap-4 overflow-x-auto pb-2 max-sm:gap-3 max-sm:pb-1">
          {items.map((item) => (
            <div
              key={item.id}
              className="w-[calc(68%-0.5rem)] flex-shrink-0 snap-start sm:w-[calc(55%-0.5rem)] md:w-[calc(33.33%-1rem)]"
            >
              <HighlightCard item={item} kind={kind} onClick={onCardClick} />
            </div>
          ))}
        </div>
        {onViewMore && (
          <div className="mt-4 text-right">
            <button
              type="button"
              onClick={onViewMore}
              className="relative inline-block pb-1 text-sm font-semibold text-primary-blue transition-all duration-300 group bg-transparent border-none cursor-pointer"
            >
              {viewMoreLabel}
              <span className="absolute left-0 bottom-0 top-6 w-0 h-[2px] bg-primary-blue transition-all duration-300 group-hover:w-full"></span>
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={sectionRef}
      className="col-span-full mb-6 mt-6 scroll-mt-24 border-t border-gray-300 pt-6"
    >
      <h2 className="mb-5 text-subtitle font-semibold text-secondary-dark">
        {title}
      </h2>
      <RevealGrid
        items={items}
        getKey={(item) => item.id}
        className="grid grid-cols-1 gap-x-5 gap-y-6 md:grid-cols-3 lg:grid-cols-5"
        renderItem={(item) => (
          <HighlightCard item={item} kind={kind} onClick={onCardClick} />
        )}
      />
      {onViewMore && (
        <div className="mt-4 text-right">
          <button
            type="button"
            onClick={onViewMore}
            className="relative inline-block pb-1 text-sm font-semibold text-primary-blue transition-all duration-300 group bg-transparent border-none cursor-pointer"
          >
            {viewMoreLabel}
            <span className="absolute left-0 bottom-0 top-6 w-0 h-[2px] bg-primary-blue transition-all duration-300 group-hover:w-full"></span>
          </button>
        </div>
      )}
    </div>
  );
};

export default AiDestinationHighlightSection;
