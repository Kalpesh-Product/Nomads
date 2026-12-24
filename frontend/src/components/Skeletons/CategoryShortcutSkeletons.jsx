const CategoryShortcutSkeletons = ({
  count = 11,
  itemClassName,
  iconBoxClassName,
  labelClassName,
}) => (
  <>
    {Array.from({ length: count }).map((_, index) => (
      <div
        key={`category-shortcut-skeleton-${index}`}
        className={itemClassName}
        aria-hidden="true"
      >
        <div className="flex min-h-[3.5rem] w-full flex-col items-center justify-start gap-1">
          <div
            className={`${iconBoxClassName} wono-shimmer rounded-md`}
          />
          <div
            className={`${labelClassName} wono-shimmer h-2.5 rounded-full`}
          />
        </div>
      </div>
    ))}
  </>
);

export default CategoryShortcutSkeletons;
