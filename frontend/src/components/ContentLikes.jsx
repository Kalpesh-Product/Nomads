import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AiFillHeart } from "react-icons/ai";
import { useNavigate } from "react-router-dom";
import useAuth from "../hooks/useAuth";
import useAxiosPrivate from "../hooks/useAxiosPrivate";
import useContentLikes from "../hooks/useContentLikes";
import { HighlightCard } from "./AiDestinationHighlightSection";
import ListingCard from "./ListingCard";

const INITIAL_PREVIEW_COUNT = 5;
const labels = { blog: "Blogs", news: "News", place: "Places", event: "Events" };

const toLikedHighlight = (item, kind) => ({
  ...item,
  id: item._id,
  title: item.mainTitle || item.eventName || item.placeName || item.title,
  image: item.mainImage || item.image,
  location: kind === "blog" || kind === "news"
    ? item.author || item.source || (kind === "blog" ? "Author" : "Source")
    : item.address || item.venue || item.destination,
  meta: kind === "event" ? item.month : kind === "place" ? item.rating
    : item.date && !Number.isNaN(new Date(item.date).getTime())
      ? new Date(item.date).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }).replaceAll("/", "-") : item.date || "",
  description: item.mainContent || item.shortDescription || item.description,
});

export default function ContentLikes({ contentFilter = "all" }) {
  const { auth } = useAuth();
  const userId = auth?.user?._id || auth?.user?.id;
  const axiosPrivate = useAxiosPrivate();
  const { likes, isLoading, isError, refetch } = useContentLikes();
  const [expanded, setExpanded] = useState({});
  const [showAllListings, setShowAllListings] = useState(false);
  const navigate = useNavigate();

  const {
    data: likedListings = [],
    isLoading: isListingsLoading,
  } = useQuery({
    queryKey: ["userLikes", userId],
    queryFn: async () => {
      if (!userId) return [];
      const res = await axiosPrivate.get(`/user/likes/${userId}`);
      return Array.isArray(res.data) ? res.data : [];
    },
    enabled: !!userId,
    staleTime: 1000 * 60 * 2,
    refetchOnMount: "always",
  });
  const showListings = contentFilter === "all" || contentFilter === "listings";
  const visibleListings = showAllListings
    ? likedListings
    : likedListings.slice(0, INITIAL_PREVIEW_COUNT);
  const openLiked = (item, kind) => {
    const selectedStateLabel = item.destination || "Destination";
    if (kind === "event" || kind === "place") {
      navigate(`/${kind === "event" ? "events" : "places"}/${item._id}`, {
        state: { item, selectedStateLabel },
      });
    } else {
      navigate(kind === "news" ? "/news/news-details" : "/blog/blog-details", {
        state: { content: item, selectedStateLabel },
      });
    }
  };
  if (isLoading) return <div className="mt-10 text-center text-gray-500">Loading liked content...</div>;
  if (isError) return (
    <div className="mt-10 text-center text-red-500">
      Could not load liked blogs, news, places and events.
      <button type="button" className="ml-2 underline" onClick={() => refetch()}>Retry</button>
    </div>
  );
  return (
    <>
      {showListings && <div>
        <h2 className="mb-6 flex items-center gap-2 text-lg font-semibold text-secondary-dark">
          <span>Liked Listings</span>
          <AiFillHeart className="text-[#ff5757]" size={24} />
        </h2>
        {isListingsLoading ? (
          <div className="text-center text-gray-500">Loading...</div>
        ) : visibleListings.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-5">
            {visibleListings.map((item) => (
              <ListingCard
                key={item._id}
                item={{ ...item, isLiked: true }}
                showVertical
                showRemoveFavoriteIcon
                removeFavoriteType="like"
                handleNavigation={() =>
                  navigate(`/listings/${encodeURIComponent(item.companyName)}`, {
                    state: { companyId: item.companyId, type: item.companyType },
                  })
                }
              />
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-dotted p-6 text-center text-gray-500">
            You haven't liked any listings yet.
          </div>
        )}
        {likedListings.length > INITIAL_PREVIEW_COUNT && (
          <div className="mt-6 flex justify-end">
            <button type="button" className="text-sm font-semibold text-black"
              onClick={() => setShowAllListings((previous) => !previous)}>
              {showAllListings ? "Show less" : "View more →"}
            </button>
          </div>
        )}
      </div>}

      {Object.entries(labels)
        .filter(([kind]) => contentFilter === "all" || contentFilter === kind)
        .map(([kind, label], index) => {
        const items = likes.filter((like) => like.kind === kind);
        return (
          <div key={kind} className="mt-8 first:mt-0">
            {index > 0 && <hr className="mb-10 border-gray-200" />}
            <h2 className="mb-6 flex items-center gap-2 text-lg font-semibold text-secondary-dark">
              <span>Liked {label}</span>
              <AiFillHeart className="text-[#ff5757]" size={24} />
            </h2>
            {items.length ? (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-5">
                {(expanded[kind] ? items : items.slice(0, 5)).map(({ item }) => (
                  <HighlightCard key={item._id} item={toLikedHighlight(item, kind)} kind={kind}
                    onClick={(card) => openLiked(card, kind)}
                    showRemoveFavoriteIcon removeFavoriteType="like" />
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dotted p-6 text-center text-gray-500">
                You haven't liked any {label.toLowerCase()} yet.
              </div>
            )}
            {items.length > 5 && (
              <div className="mt-6 flex justify-end">
                <button type="button" className="text-sm font-semibold text-black"
                  onClick={() => setExpanded((previous) => ({ ...previous, [kind]: !previous[kind] }))}>
                  {expanded[kind] ? "Show less" : "View more →"}
                </button>
              </div>
            )}
          </div>
        );
        })}
    </>
  );
}
