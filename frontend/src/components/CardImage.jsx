import { useEffect, useRef, useState } from "react";
import { cardImageUrl } from "../utils/cardImageUrl";

// Picture for a card: shows a grey shimmer placeholder until the picture has fully loaded,
// then fades it in, so visitors never see a half-drawn or empty picture.
// Uses the small card copy of our S3 pictures when `useCardCopy` is on, and falls back to
// the full-size picture if that copy is missing.
const CardImage = ({
  src,
  alt = "",
  className = "",
  wrapperClassName = "",
  useCardCopy = true,
  fallbackSrc,
  ...imgProps
}) => {
  const preferred = useCardCopy ? cardImageUrl(src) : src;
  const [current, setCurrent] = useState(preferred);
  const [status, setStatus] = useState("loading"); // loading | loaded | failed
  const imgRef = useRef(null);

  useEffect(() => {
    setCurrent(preferred);
    setStatus("loading");
  }, [preferred]);

  // A picture already in the browser's cache can finish before React listens for "load".
  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) setStatus("loaded");
  }, [current]);

  const handleError = () => {
    if (current !== src && current !== fallbackSrc && src) {
      setCurrent(src); // card copy missing - use the full-size picture
      return;
    }
    if (fallbackSrc && current !== fallbackSrc) {
      setCurrent(fallbackSrc);
      return;
    }
    setStatus("failed");
  };

  return (
    <div
      className={`relative overflow-hidden ${wrapperClassName}`}
      data-loaded={status === "loaded"}
    >
      {status !== "loaded" && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 ${status === "loading" ? "wono-shimmer" : "bg-gray-200"}`}
        />
      )}
      <img
        ref={imgRef}
        src={current}
        alt={alt}
        decoding="async"
        {...imgProps}
        onLoad={() => setStatus("loaded")}
        onError={handleError}
        className={`${className} transition-opacity duration-500 ${
          status === "loaded" ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
};

export default CardImage;
