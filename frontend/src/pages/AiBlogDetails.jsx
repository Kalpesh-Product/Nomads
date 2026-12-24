import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "driver.js/dist/driver.css";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion as Motion } from "motion/react";
import {
  ArrowRight,
  CalendarDays,
  Clock3,
  MapPin,
  PenLine,
} from "lucide-react";
import axios from "../utils/axios";
import ContentShareButton from "../components/ContentShareButton";
import humanDate from "../utils/humanDate";
import formatCount from "../utils/formatCount";
import ContentSaveButton from "../components/ContentSaveButton";
import ContentLikeButton from "../components/ContentLikeButton";
import ArticleComments from "../components/ArticleComments";
import { createDriverGuide } from "../utils/driverGuide";

const AI_CONTENT_DETAIL_GUIDE_SEEN_KEY_PREFIX =
  "wono-ai-content-detail-guide-seen";
const ARE_GUIDES_TEMPORARILY_DISABLED = false;
const getStoredPreviewContent = (search = "") => {
  const previewKey = new URLSearchParams(search).get("previewKey");
  if (!previewKey) return null;

  try {
    const storedContent =
      localStorage.getItem(previewKey) || sessionStorage.getItem(previewKey);
    return storedContent ? JSON.parse(storedContent) : null;
  } catch {
    return null;
  }
};

const normalizeArticleContent = (content = {}) => ({
  ...content,
  mainTitle: content.mainTitle || content.title || "",
  mainImage: content.mainImage || content.image || "",
  mainContent:
    content.mainContent || content.content || content.description || "",
  sections: Array.isArray(content.sections) ? content.sections : [],
});

const getReadingTime = (content = {}) => {
  const sectionText = (content.sections || [])
    .map((section) => `${section.title || ""} ${section.content || ""}`)
    .join(" ");
  const words = `${content.mainTitle || ""} ${content.mainContent || ""} ${sectionText}`
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  return Math.max(1, Math.ceil(words / 220));
};

const getArticleTags = (content = {}) =>
  [content.blogType, content.destination, "Digital nomad"]
    .filter(Boolean)
    .filter((tag, index, tags) => tags.indexOf(tag) === index)
    .slice(0, 4);

const normalizeArticleText = (value = "") =>
  String(value)
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const ArticleSectionTitle = ({ title }) => {
  const normalizedTitle = String(title || "").trim();
  const numberedTitle = normalizedTitle.match(/^(\d+[.)])\s+(.+)$/);

  return (
    <h2 className="w-full text-xl font-bold leading-tight tracking-[-0.02em] text-black sm:text-title">
      {numberedTitle ? (
        <span className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2">
          <span>{numberedTitle[1]}</span>
          <span>{numberedTitle[2]}</span>
        </span>
      ) : (
        normalizedTitle
      )}
    </h2>
  );
};

const reveal = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.16 },
  transition: { duration: 0.5, ease: "easeOut" },
};

const AiBlogDetails = () => {
  // const newsContent = [
  //   {
  //     id: 1,
  //     title: "Content Title 1",
  //     image: "https://wallpapercave.com/wp/w8Lgiy5.jpg",
  //     content:
  //       "Lorem, ipsum dolor sit amet consectetur adipisicing elit. Omnisdolorum reprehenderit natus quo facilis ea facere iste illum fugiattenetur, mollitia assumenda pariatur sunt voluptatem itaque quisdolore voluptas! Minima molestias tenetur modi tempore velit laborumaccusantium cupiditate nemo culpa nesciunt ex enim eligendiobcaecati ducimus, harum alias provident atque dolore perferendisquam deserunt deleniti maiores optio! Accusamus omnis libero cumquerem autem voluptates. Quas, cum eos. Dolores, tempore sit?",
  //   },
  //   {
  //     id: 2,
  //     title: "Content Title 2",
  //     image: "https://wallpapercave.com/wp/w8Lgiy5.jpg",
  //     content:
  //       "Lorem, ipsum dolor sit amet consectetur adipisicing elit. Omnisdolorum reprehenderit natus quo facilis ea facere iste illum fugiattenetur, mollitia assumenda pariatur sunt voluptatem itaque quisdolore voluptas! Minima molestias tenetur modi tempore velit laborumaccusantium cupiditate nemo culpa nesciunt ex enim eligendiobcaecati ducimus, harum alias provident atque dolore perferendisquam deserunt deleniti maiores optio! Accusamus omnis libero cumquerem autem voluptates. Quas, cum eos. Dolores, tempore sit?",
  //   },
  //   {
  //     id: 3,
  //     title: "Content Title 3",
  //     image: "https://wallpapercave.com/wp/w8Lgiy5.jpg",
  //     content:
  //       "Lorem, ipsum dolor sit amet consectetur adipisicing elit. Omnisdolorum reprehenderit natus quo facilis ea facere iste illum fugiattenetur, mollitia assumenda pariatur sunt voluptatem itaque quisdolore voluptas! Minima molestias tenetur modi tempore velit laborumaccusantium cupiditate nemo culpa nesciunt ex enim eligendiobcaecati ducimus, harum alias provident atque dolore perferendisquam deserunt deleniti maiores optio! Accusamus omnis libero cumquerem autem voluptates. Quas, cum eos. Dolores, tempore sit?",
  //   },
  //   {
  //     id: 4,
  //     title: "Content Title 4",
  //     image: "https://wallpapercave.com/wp/w8Lgiy5.jpg",
  //     content:
  //       "Lorem, ipsum dolor sit amet consectetur adipisicing elit. Omnisdolorum reprehenderit natus quo facilis ea facere iste illum fugiattenetur, mollitia assumenda pariatur sunt voluptatem itaque quisdolore voluptas! Minima molestias tenetur modi tempore velit laborumaccusantium cupiditate nemo culpa nesciunt ex enim eligendiobcaecati ducimus, harum alias provident atque dolore perferendisquam deserunt deleniti maiores optio! Accusamus omnis libero cumquerem autem voluptates. Quas, cum eos. Dolores, tempore sit?",
  //   },
  // ];
  const location = useLocation();
  const contentType = location.pathname.includes("/news/") ? "news" : "blog";
  const searchParams = new URLSearchParams(location.search);
  const sharedContentId = searchParams.get("id");
  const sharedDestination = searchParams.get("destination");
  const { data: sharedContent, isPending: isSharedContentPending } = useQuery({
    queryKey: ["sharedContent", contentType, sharedContentId, sharedDestination],
    queryFn: async () => {
      const resource = contentType === "news" ? "news" : "blogs";
      const { data } = await axios.get(`/${resource}/get-${resource}`, {
        params: sharedDestination ? { destination: sharedDestination } : {},
      });
      return data.find((article) => article._id === sharedContentId) || null;
    },
    enabled: !!sharedContentId && !location.state?.content && !searchParams.has("previewKey"),
    refetchOnWindowFocus: false,
  });
  const content = normalizeArticleContent(
    location.state?.content || getStoredPreviewContent(location.search) || sharedContent || {},
  );
  const [likeCount, setLikeCount] = useState(content.likeCount || 0);
  useEffect(() => {
    setLikeCount(content.likeCount || 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content._id]);
  const { data: relatedContent = [] } = useQuery({
    queryKey: ["relatedContent", contentType, content.destination],
    queryFn: async () => {
      const resource = contentType === "news" ? "news" : "blogs";
      const { data } = await axios.get(`/${resource}/get-${resource}`, {
        params: content.destination ? { destination: content.destination } : {},
      });
      return Array.isArray(data) ? data : [];
    },
    enabled: Boolean(content.destination && !searchParams.has("previewKey")),
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    // location.state carries a snapshot from whatever list the user came from,
    // which can be stale if they just liked it there — resync once the fresh
    // copy of this same article arrives.
    const fresh = relatedContent.find((article) => article?._id === content._id);
    if (fresh && typeof fresh.likeCount === "number") {
      setLikeCount(fresh.likeCount);
    }
  }, [relatedContent, content._id]);
  const shareUrl = new URL(location.pathname, window.location.origin);
  if (content._id) shareUrl.searchParams.set("id", content._id);
  if (content.destination) shareUrl.searchParams.set("destination", content.destination);
  const newsContent = content?.sections || [];
  const readingTime = useMemo(() => getReadingTime(content), [content]);
  const articleTags = useMemo(() => getArticleTags(content), [content]);
  const relatedArticles = useMemo(
    () =>
      relatedContent
        .filter((article) => article?._id && article._id !== content._id)
        .sort(
          (first, second) =>
            new Date(second.date || second.createdAt || 0) -
            new Date(first.date || first.createdAt || 0),
        )
        .slice(0, 4),
    [content._id, relatedContent],
  );
  const contentDetailGuideSeenKey = `${AI_CONTENT_DETAIL_GUIDE_SEEN_KEY_PREFIX}-${contentType}`;
  const hasAutoStartedContentDetailGuideRef = useRef(false);

  const [activeImage, setActiveImage] = useState(null);

  const handleImageOpen = (imageUrl) => {
    if (imageUrl) {
      setActiveImage(imageUrl);
    }
  };

  const handleImageClose = () => {
    setActiveImage(null);
  };

  const goToHostsContentCopyright = () => {
    if (window.location.hostname.includes("localhost")) {
      window.location.href = "http://host.localhost:5173/content-and-copyright";
    } else {
      window.location.href = "https://host.wono.co/content-and-copyright";
    }
  };

  const startContentDetailGuide = useCallback(() => {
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
        selector: '[data-tour="content-breadcrumb"]',
        popover: {
          title: "Breadcrumb navigation",
          description:
            "Use this path to jump back to the selected region, destination, or content category.",
          side: "bottom",
          align: "start",
        },
      },
      {
        selector: '[data-tour="content-meta-section"]',
        popover: {
          title: contentType === "news" ? "News details" : "Blog details",
          description:
            contentType === "news"
              ? "This section shows the publisher, date, and original source for the news item."
              : "This section shows the author, date, and source for the blog post.",
          side: "top",
          align: "center",
        },
      },
      // Disclaimer guide hidden for now. Uncomment when needed again.
      // {
      //   selector: CONTENT_DISCLAIMER_TOUR_SELECTOR,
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
      guideSeenKey: contentDetailGuideSeenKey,
    });

    guide?.drive();
  }, [contentDetailGuideSeenKey, contentType]);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      ARE_GUIDES_TEMPORARILY_DISABLED ||
      !content ||
      hasAutoStartedContentDetailGuideRef.current ||
      window.localStorage.getItem(contentDetailGuideSeenKey) === "1"
    ) {
      return undefined;
    }

    hasAutoStartedContentDetailGuideRef.current = true;

    const guideDelay = window.setTimeout(() => {
      startContentDetailGuide();
    }, 700);

    return () => {
      window.clearTimeout(guideDelay);
    };
  }, [content, contentDetailGuideSeenKey, startContentDetailGuide]);

  if (sharedContentId && !location.state?.content && !searchParams.has("previewKey") && !sharedContent) {
    return (
      <p role="status" className="mx-auto max-w-[80rem] p-4 text-gray-600 lg:mx-0 lg:px-0">
        {isSharedContentPending ? "Loading article..." : "This article is unavailable."}
      </p>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[80rem] lg:max-w-none px-3 pb-10 pt-2 text-black sm:px-6 lg:px-0">
      <Motion.header
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: "easeOut" }}
        className="relative isolate min-h-[18rem] overflow-hidden rounded-[1.35rem] bg-slate-950 sm:min-h-[19rem] lg:min-h-[20rem]"
      >
        <img
          src={content?.mainImage || content?.image || "https://wallpapercave.com/wp/w8Lgiy5.jpg"}
          alt={content?.mainTitle || "Article cover"}
          className="absolute inset-0 h-full w-full cursor-zoom-in object-cover transition duration-700 hover:scale-[1.02]"
          onClick={() => handleImageOpen(content?.mainImage || content?.image)}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/55 to-slate-950/5" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-slate-950/20" />

        {content._id && !searchParams.has("previewKey") && (
          <div className="absolute right-3 top-5 z-10 flex items-start gap-3 sm:right-8 sm:top-7 sm:gap-4 lg:right-10">
            <div className="flex flex-col items-center gap-1">
              <div className="rounded-full transition hover:scale-110 [&:hover_button]:!border-red-300 [&:hover_button]:!bg-red-50 [&:hover_svg]:!text-[#ff5757]">
                <ContentLikeButton item={content} kind={contentType} variant="detail" onLiked={setLikeCount} />
              </div>
              <span className="text-xs font-semibold text-white drop-shadow">{formatCount(likeCount)}</span>
            </div>
            <div className="rounded-full transition hover:scale-110 [&:hover_button]:!border-primary-blue [&:hover_button]:!bg-primary-blue [&:hover_svg]:!text-white">
              <ContentSaveButton item={content} kind={contentType} variant="detail" />
            </div>
            <div className="rounded-full transition hover:scale-110 [&:hover_button]:!border-primary-blue [&:hover_button]:!bg-primary-blue [&:hover_svg]:!text-white">
              <ContentShareButton
                title={content.mainTitle}
                url={shareUrl.toString()}
                kind={contentType}
                contentId={content._id}
              />
            </div>
          </div>
        )}

        <div className="relative flex min-h-[18rem] max-w-3xl flex-col justify-center px-5 py-8 text-white sm:min-h-[19rem] sm:px-8 lg:min-h-[20rem] lg:px-10">
          <span className="mb-2 inline-flex w-fit items-center rounded-full bg-white/15 px-4 py-1.5 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-white backdrop-blur-sm sm:text-xs">
            {content.destination
              ? `${content.destination} ${contentType === "news" ? "News" : "Blog"}`
              : contentType === "news"
                ? "Destination News"
                : "Destination Blog"}
          </span>
          <h1 className="max-w-[19ch] text-balance text-3xl font-bold leading-[1.15] tracking-[-0.03em] sm:text-4xl lg:text-5xl">
            {content?.mainTitle || content?.title || "A new story from the WoNo community"}
          </h1>
          <div data-tour="content-meta-section" className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-white/85 sm:text-sm">
            <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} />{humanDate(content?.date) || "Recently published"}</span>
            <span className="inline-flex items-center gap-1.5"><Clock3 size={14} />{readingTime} min read</span>
            {content.destination && <span className="inline-flex items-center gap-1.5"><MapPin size={14} />{content.destination}</span>}
            {content.author && <span className="inline-flex items-center gap-1.5 truncate"><PenLine size={14} />By {content.author}</span>}
          </div>
        </div>
      </Motion.header>

      <div className="mt-8 grid gap-12 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start 2xl:grid-cols-[minmax(0,1fr)_26rem] 2xl:gap-20">
        <main className="min-w-0">
          <Motion.div {...reveal} className="border-b border-slate-200 pb-9">
            <p className="max-w-[56rem] whitespace-pre-line text-content leading-7 text-black/80">
              {normalizeArticleText(content?.mainContent || content?.content || "Discover ideas, places and perspectives shared by the WoNo community.")}
            </p>
          </Motion.div>

          {newsContent.length > 0 && (
          <section className="space-y-12 pt-10">
            {newsContent.map((item, index) => (
              <Motion.article
                {...reveal}
                key={item.id || item._id || `${item.title}-${index}`}
                className="border-b border-slate-200 pb-12 last:border-b-0 last:pb-0"
              >
                <ArticleSectionTitle title={item.title} />
                {item.image && (
                  <button
                    type="button"
                    className="mt-5 mb-6 block w-full overflow-hidden rounded-2xl bg-slate-100 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue focus-visible:ring-offset-2"
                    onClick={() => handleImageOpen(item.image)}
                    aria-label={`Open image for ${item.title}`}
                  >
                    <img
                      src={item.image}
                      alt={item.title || "Article image"}
                      className="aspect-[16/9] w-full object-cover transition duration-500 hover:scale-[1.02] sm:aspect-[2/1]"
                    />
                  </button>
                )}
                <div className="mt-4 max-w-[56rem] whitespace-pre-line text-[1.05rem] leading-8 text-black/80">
                  {normalizeArticleText(item.content)}
                </div>
              </Motion.article>
            ))}
          </section>
          )}

          <Motion.section {...reveal} className="my-5 overflow-hidden rounded-[1.5rem] bg-primary-blue px-6 py-8 text-white sm:px-9 sm:py-10">
            <div className="flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 lg:max-w-xl">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15"><PenLine size={21} /></span>
                  <h2 className="text-xl font-bold sm:text-title">Your perspective belongs here.</h2>
                </div>
                <p className="mt-3 leading-7 text-white/80">Share a local insight, remote-work lesson, or destination story with nomads around the world.</p>
              </div>
              <Link to="/become-a-contributor" className="group inline-flex w-fit shrink-0 items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-primary-blue transition hover:-translate-y-0.5 hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-white/50">
                Become a contributor <ArrowRight size={17} className="transition group-hover:translate-x-1" />
              </Link>
            </div>
          </Motion.section>

          <footer className="mt-10 flex flex-wrap items-center justify-between gap-5 border-y border-slate-200 py-6 text-sm text-black/70">
            <div>
              <p className="font-semibold text-black">{content?.author || "WoNo editorial"}</p>
              <p className="mt-1">Published {humanDate(content?.date) || "recently"}</p>
            </div>
            <p className="max-w-xs text-right">
              Source: {typeof content?.source === "object" ? content?.source?.name || "WoNo community" : content?.source || "WoNo community"}
            </p>
          </footer>

          {content._id && !searchParams.has("previewKey") && (
            <div id="article-comments" className="mt-10">
              <ArticleComments key={`${contentType}-${content._id}`} articleId={content._id} kind={contentType} title={content.mainTitle} />
            </div>
          )}
        </main>

        <aside className="space-y-7 lg:sticky lg:top-6">
          {relatedArticles.length > 0 && (
            <section aria-labelledby="related-articles-heading">
              <div className="mb-5 flex items-end justify-between border-b border-slate-200 pb-3">
                <h2 id="related-articles-heading" className="text-xl font-bold text-black">
                  {contentType === "news" ? "Related News" : "Related Blogs"}
                </h2>
              </div>
              <div className="divide-y divide-slate-200">
                {relatedArticles.map((article) => (
                  <Link
                    key={article._id}
                    to={`/${contentType === "news" ? "news/news-details" : "blog/blog-details"}?id=${encodeURIComponent(article._id)}&destination=${encodeURIComponent(article.destination || "")}`}
                    state={{ content: article, selectedStateLabel: article.destination }}
                    className="group grid grid-cols-[5.5rem_1fr] gap-3 py-4 first:pt-0"
                  >
                    <div className="aspect-square overflow-hidden rounded-xl bg-slate-100">
                      <img src={article.mainImage || article.image} alt={article.mainTitle || article.title || "Related article image"} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="line-clamp-3 text-sm font-bold leading-5 text-black transition group-hover:text-primary-blue">{article.mainTitle || article.title}</h3>
                      <p className="mt-2 flex items-center gap-1.5 text-xs text-black/60"><CalendarDays size={13} />{humanDate(article.date) || "Recently"}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="overflow-hidden rounded-[1.5rem] bg-primary-blue/10 p-6">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary-blue text-white"><PenLine size={19} /></span>
            <h2 className="mt-5 text-2xl font-bold leading-tight text-black">Have a story worth sharing?</h2>
            <p className="mt-3 text-sm leading-6 text-black/70">Help fellow nomads discover better places, people, and ways to work.</p>
            <Link to="/become-a-contributor" className="group mt-6 inline-flex items-center gap-2 text-sm font-bold text-primary-blue">
              Start contributing <ArrowRight size={16} className="transition group-hover:translate-x-1" />
            </Link>
          </section>

          {articleTags.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-bold uppercase tracking-[0.14em] text-black/50">Explore this story</h2>
              <div className="flex flex-wrap gap-2">
                {articleTags.map((tag) => <span key={tag} className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-black/80">{tag}</span>)}
              </div>
            </section>
          )}
        </aside>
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
              ✕
            </button>
            <img
              src={activeImage}
              alt="Expanded content"
              className="max-h-[85vh] w-full rounded-lg object-contain shadow-xl"
            />
          </div>
        </div>
      )}

      {/* Content & Source Disclaimer */}
      <div
        data-tour="content-disclaimer-section"
        className="text-[0.5rem] text-gray-500 leading-relaxed mt-5"
      >
        <p className="mb-2">
          <b>Source:</b> All above content, images and details have been sourced
          from publicly available information.
        </p>
        <p className="mb-2">
          <b>Content and Copyright Disclaimer:</b> WoNo is a nomad services and
          informational platform that aggregates and presents publicly available
          information about co-working spaces, co-living spaces, serviced
          apartments, hostels, workation spaces, meeting rooms, working cafés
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
          used for direct monetization, resale, or advertising gain. WoNo’s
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
    </div>
  );
};

export default AiBlogDetails;
