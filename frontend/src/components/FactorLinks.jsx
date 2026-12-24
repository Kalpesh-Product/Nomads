import { useEffect, useState } from "react";

const LINE = "#0a9fe0";

// The middle layer's left node in AlgorithmLayers (467 × 293 viewBox).
const HUB = { x: 125 / 467, y: 134 / 293, radius: 5.3 / 467 };

const measureLinks = (container) => {
  const diagram = container.querySelector(".wh-algo-svg");
  if (!diagram) return [];

  const origin = container.getBoundingClientRect();
  const box = diagram.getBoundingClientRect();
  const endX = box.left - origin.left + box.width * (HUB.x - HUB.radius);
  const endY = box.top - origin.top + box.height * HUB.y;

  return Array.from(
    container.querySelectorAll(".wh-factor-chip.is-highlighted"),
    (chip) => {
      const rect = chip.getBoundingClientRect();
      const x = rect.right - origin.left;
      const y = rect.top - origin.top + rect.height / 2;
      const bend = (endX - x) / 2;
      return {
        x,
        y,
        d: `M${x} ${y}C${x + bend} ${y} ${endX - bend} ${endY} ${endX} ${endY}`,
      };
    },
  );
};

// Joins each highlighted factor to the diagram. Hidden by CSS once the cards stack.
const FactorLinks = ({ containerRef }) => {
  const [links, setLinks] = useState([]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const update = () => setLinks(measureLinks(container));
    const observer = new ResizeObserver(update);
    observer.observe(container);
    container
      .querySelectorAll(".wh-factor-grid, .wh-intel-center, .wh-algo-svg")
      .forEach((element) => observer.observe(element));
    update();

    return () => observer.disconnect();
  }, [containerRef]);

  return (
    <svg className="wh-factor-links" aria-hidden="true" focusable="false">
      {links.map((link) => (
        <g key={link.y}>
          <path
            d={link.d}
            fill="none"
            stroke={LINE}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx={link.x} cy={link.y} r="4" fill={LINE} />
        </g>
      ))}
    </svg>
  );
};

export default FactorLinks;
