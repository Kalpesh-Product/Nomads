const ListingCardsSkeleton = ({
  className = "",
  itemClassName = "",
  sections = 2,
  cardsPerSection = 5,
  showTitle = true,
}) => (
  <div role="status" aria-label="Loading listings">
    {Array.from({ length: sections }, (_, sectionIndex) => (
      <div key={sectionIndex} aria-hidden="true" className="mb-10">
        {showTitle && (
          <div className="wono-shimmer mb-5 h-5 w-56 max-w-[70%] rounded-full" />
        )}
        <div className={className}>
          {Array.from({ length: cardsPerSection }, (_, cardIndex) => (
            <div
              key={cardIndex}
              className={`flex flex-col gap-2 ${itemClassName}`}
            >
              <div className="wono-shimmer aspect-square w-full rounded-3xl border border-gray-200" />
              <div className="flex flex-col gap-2 px-4 pt-1">
                <div className="wono-shimmer h-3 w-3/4 rounded-full" />
                <div className="wono-shimmer h-3 w-1/2 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    ))}
  </div>
);

export default ListingCardsSkeleton;
