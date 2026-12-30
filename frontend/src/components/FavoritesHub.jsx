import { useEffect, useRef, useState } from "react";
import { createElement } from "react";
import { AiFillHeart } from "react-icons/ai";
import { BsBookmarkFill } from "react-icons/bs";
import { FaCheck } from "react-icons/fa";
import { HiOutlineChevronDown } from "react-icons/hi";
import Favorites from "../pages/Favorites";
import ContentLikes from "./ContentLikes";
import Container from "./Container";

const sections = [
  { id: "destinations", label: "Favorite Destinations", icon: AiFillHeart },
  { id: "saved", label: "Saved", icon: BsBookmarkFill },
  { id: "liked", label: "Liked", icon: AiFillHeart },
];

const filters = [
  { id: "all", label: "All" },
  { id: "listings", label: "Listings" },
  { id: "blog", label: "Blogs" },
  { id: "news", label: "News" },
  { id: "event", label: "Events" },
  { id: "place", label: "Places" },
];

export default function FavoritesHub({ initialSection = "destinations" }) {
  const [activeSection, setActiveSection] = useState(initialSection);
  const [activeFilter, setActiveFilter] = useState("all");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterRef = useRef(null);
  const sectionTabRefs = useRef({});

  const isContentSection = activeSection === "saved" || activeSection === "liked";
  const selectedFilterLabel =
    filters.find((filter) => filter.id === activeFilter)?.label || "All";

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (filterRef.current && !filterRef.current.contains(event.target)) {
        setIsFilterOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    const activeTab = sectionTabRefs.current[activeSection];
    if (!activeTab) return;

    requestAnimationFrame(() => {
      activeTab.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    });
  }, [activeSection]);

  return (
    <Container
      padding={false}
      className="!w-full !min-w-0 !max-w-none !px-0"
    >
      <div className="min-h-screen rounded-xl bg-white py-4 font-sans text-[#364D59] sm:py-6">
        <div className="border-b border-gray-200">
          <div className="scrollbar-hide flex items-center justify-start gap-2 overflow-x-auto sm:justify-center sm:gap-8" role="tablist" aria-label="Favorites sections">
            {sections.map(({ id, label, icon }) => {
              const active = activeSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  ref={(element) => {
                    sectionTabRefs.current[id] = element;
                  }}
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveSection(id);
                    setIsFilterOpen(false);
                    if (id === "destinations") setActiveFilter("all");
                  }}
                  className={`relative flex min-h-10 shrink-0 items-center gap-2 px-3 pb-2 pt-1 font-sans text-sm font-medium leading-5 transition-colors sm:text-base ${
                    active ? "text-secondary-dark" : "text-gray-400 hover:text-secondary-dark"
                  }`}
                >
                  {createElement(icon, {
                    size: 17,
                    className: active && (id === "liked" || id === "destinations") ? "text-[#ff5757]" : active && id === "saved" ? "text-primary-blue" : "",
                  })}
                  {label}
                  {active && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary-blue" />}
                </button>
              );
            })}
          </div>
        </div>

        {isContentSection && (
          <div className="mt-4 flex w-full items-center justify-end gap-3 border-b border-gray-100 pb-4">
            <span className="whitespace-nowrap font-sans text-sm text-black/70">Filter by</span>
            <div ref={filterRef} className="relative min-w-0 flex-1 sm:w-52 sm:flex-none">
              <button
                type="button"
                onClick={() => setIsFilterOpen((current) => !current)}
                className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-full border border-sky-500 bg-sky-500 px-4 py-2 font-sans text-sm font-medium text-white"
                aria-haspopup="listbox"
                aria-expanded={isFilterOpen}
              >
                <span>{selectedFilterLabel}</span>
                <HiOutlineChevronDown
                  size={18}
                  className={`transition-transform ${isFilterOpen ? "rotate-180" : ""}`}
                />
              </button>
              {isFilterOpen && (
                <div className="absolute right-0 top-full z-40 mt-3 w-full rounded-2xl border border-sky-100 bg-white p-2 shadow-[0_12px_30px_rgba(15,23,42,0.12)]">
                  <ul role="listbox" aria-label="Favorites content filter">
                    {filters.map(({ id, label }) => {
                      const isSelected = activeFilter === id;
                      return (
                        <li key={id}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              setActiveFilter(id);
                              setIsFilterOpen(false);
                            }}
                            className={`group flex w-full items-center rounded-xl px-3 py-2 text-left font-sans text-sm transition-colors ${
                              isSelected
                                ? "bg-sky-50 font-medium text-sky-600"
                                : "text-black/80 hover:bg-slate-50"
                            }`}
                          >
                            <span className="mr-2 inline-flex w-4 shrink-0 items-center justify-center">
                              <FaCheck
                                size={13}
                                className={`text-primary-blue transition-opacity ${
                                  isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                                }`}
                              />
                            </span>
                            {label}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="pt-6">
          {activeSection === "destinations" ? (
            <Favorites
              showDestinationFavorites
              showSavedContent={false}
              showRemoveFavoriteIcons
              embedded
            />
          ) : activeSection === "saved" ? (
            <Favorites
              showSavedContent
              contentFilter={activeFilter}
              showRemoveFavoriteIcons
              embedded
            />
          ) : (
            <ContentLikes contentFilter={activeFilter} />
          )}
        </div>
      </div>
    </Container>
  );
}
