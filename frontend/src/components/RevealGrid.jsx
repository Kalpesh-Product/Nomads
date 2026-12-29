import { useRef } from "react";
import { motion as Motion, useInView } from "motion/react";

const HIDDEN = { opacity: 0, y: 20 };
const SHOWN = { opacity: 1, y: 0 };

// Grid whose cards slide in one by one, left to right, the first time the
// visitor scrolls to it. Cards added later ("View more") slide in as well.
const RevealGrid = ({ items, getKey, renderItem, className = "" }) => {
  const gridRef = useRef(null);
  const isInView = useInView(gridRef, {
    once: true,
    margin: "0px 0px -10% 0px",
  });

  return (
    <div ref={gridRef} className={className}>
      {items.map((item, index) => (
        <Motion.div
          key={getKey(item)}
          initial={HIDDEN}
          animate={isInView ? SHOWN : HIDDEN}
          transition={{ duration: 0.4, delay: index * 0.1, ease: "easeOut" }}
        >
          {renderItem(item)}
        </Motion.div>
      ))}
    </div>
  );
};

export default RevealGrid;
