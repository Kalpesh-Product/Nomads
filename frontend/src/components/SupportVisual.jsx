import { useEffect, useRef, useState } from "react";

const LINE = "#0a9fe0";
const WIDTH = 552;
const HEIGHT = 440;
const SHAPE =
  "M250 5C320 5 345 45 395 70C455 98 505 125 505 205C505 290 480 345 430 390C385 428 330 433 290 430C200 425 140 395 95 335C55 285 45 235 46 190C48 130 75 80 115 48C155 17 205 5 250 5Z";

// Points on the shape's outline, top to bottom, where each card's line lands.
const ANCHORS = {
  left: [[66, 108], [48, 225], [95, 335]],
  right: [[472, 118], [504, 230], [468, 346]],
};

const measureLinks = (figure) => {
  const box = figure.getBoundingClientRect();
  const cards = Array.from(
    figure.parentElement.querySelectorAll(".wh-support-card"),
    (card) => card.getBoundingClientRect(),
  );
  const middle = box.left + box.width / 2;
  const isLeft = (card) => card.left + card.width / 2 < middle;

  const build = (side, sideCards) =>
    sideCards.slice(0, ANCHORS[side].length).map((card, index) => {
      const [anchorX, anchorY] = ANCHORS[side][index];
      const x = (side === "left" ? card.right : card.left) - box.left;
      const y = card.top - box.top + card.height / 2;
      const endX = (anchorX / WIDTH) * box.width;
      const endY = (anchorY / HEIGHT) * box.height;
      const bend = (endX - x) / 2;
      return {
        id: `${side}-${index}`,
        x,
        y,
        endX,
        endY,
        d: `M${x} ${y}C${x + bend} ${y} ${endX - bend} ${endY} ${endX} ${endY}`,
      };
    });

  return [
    ...build("left", cards.filter(isLeft)),
    ...build("right", cards.filter((card) => !isLeft(card))),
  ];
};

const SupportVisual = ({ src, alt }) => {
  const figureRef = useRef(null);
  const [links, setLinks] = useState([]);

  useEffect(() => {
    const figure = figureRef.current;
    if (!figure) return undefined;

    const update = () => setLinks(measureLinks(figure));
    const observer = new ResizeObserver(update);
    observer.observe(figure);
    observer.observe(figure.parentElement);
    update();

    return () => observer.disconnect();
  }, []);

  return (
    <div className="wh-support-visual" ref={figureRef}>
      <svg width="0" height="0" className="wh-support-defs" aria-hidden="true">
        <clipPath id="wh-support-shape" clipPathUnits="objectBoundingBox">
          <path d={SHAPE} transform={`scale(${1 / WIDTH} ${1 / HEIGHT})`} />
        </clipPath>
      </svg>
      <img src={src} alt={alt} className="wh-support-photo" loading="lazy" />
      <svg
        className="wh-support-outline"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        aria-hidden="true"
        focusable="false"
      >
        <path d={SHAPE} fill="none" stroke="#fff" strokeWidth="6" />
      </svg>
      {/* Hidden by CSS once the cards stack. */}
      <svg className="wh-support-links" aria-hidden="true" focusable="false">
        {links.map((link) => (
          <g key={link.id} stroke={LINE}>
            <path d={link.d} fill="none" strokeWidth="1.6" />
            <circle cx={link.x} cy={link.y} r="4" fill={LINE} stroke="none" />
            <circle
              cx={link.endX}
              cy={link.endY}
              r="4"
              fill="#fff"
              strokeWidth="2"
            />
          </g>
        ))}
      </svg>
    </div>
  );
};

export default SupportVisual;
