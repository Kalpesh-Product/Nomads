const LINE = "#0a9fe0";
const LAYER_Y = { top: 64, middle: 134, bottom: 204 };

// Maps a flat 4 × 4 square onto an isometric tile centred on x = 233.
const tile = (y) => `matrix(27 12 -27 12 233 ${y - 48})`;

const Dot = ({ x, y, r = 4 }) => (
  <circle cx={x} cy={y} r={r} fill="#fff" stroke={LINE} strokeWidth="2.6" />
);

const Corners = ({ y }) => (
  <>
    <Dot x={125} y={y} />
    <Dot x={341} y={y} />
    <Dot x={233} y={y + 48} />
  </>
);

const AlgorithmLayers = ({ className = "" }) => (
  <svg
    viewBox="0 0 467 293"
    className={className}
    fill="none"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <radialGradient id="wh-algo-glow">
        <stop offset="0" stopColor="#35c3f5" stopOpacity="0.55" />
        <stop offset="1" stopColor="#35c3f5" stopOpacity="0" />
      </radialGradient>
    </defs>

    <ellipse cx="233" cy="258" rx="125" ry="30" fill="url(#wh-algo-glow)" />

    {/* Connectors to the shortlist (desktop only). FactorLinks draws the left side. */}
    <g className="wh-algo-links" stroke={LINE} strokeWidth="2">
      <path d="M463 72C402 72 408 134 341 134" />
      <path d="M463 124C410 124 402 134 341 134" />
      <path d="M463 178C402 178 408 134 341 134" />
      <g fill={LINE} stroke="none">
        <circle cx="462" cy="72" r="5" />
        <circle cx="462" cy="124" r="5" />
        <circle cx="462" cy="178" r="5" />
      </g>
    </g>

    {/* Bottom layer: terrain */}
    <g transform={tile(LAYER_Y.bottom)} stroke={LINE}>
      <path
        d="M0 0H4V4H0Z"
        fill="#e3f6fe"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
      <g strokeWidth="1" opacity="0.45">
        <path d="M0 .8C1 .5 1.4 1.3 2.2 1S3.4 .4 4 .7" vectorEffect="non-scaling-stroke" />
        <path d="M0 1.3C1 1 1.5 1.8 2.3 1.5S3.4 .9 4 1.2" vectorEffect="non-scaling-stroke" />
        <path d="M0 1.8C1 1.6 1.5 2.3 2.4 2S3.4 1.5 4 1.8" vectorEffect="non-scaling-stroke" />
        <path d="M0 2.9C.9 2.6 1.6 3.3 2.4 3S3.4 2.6 4 2.8" vectorEffect="non-scaling-stroke" />
        <path d="M0 3.4C.9 3.1 1.6 3.8 2.4 3.5S3.4 3.1 4 3.3" vectorEffect="non-scaling-stroke" />
      </g>
    </g>
    <path
      d="M125 204L168 200L206 216L233 238L262 206L298 196L341 204"
      stroke={LINE}
      strokeWidth="1.8"
    />
    <g fill={LINE}>
      <circle cx="168" cy="200" r="2.8" />
      <circle cx="206" cy="216" r="2.8" />
      <circle cx="262" cy="206" r="2.8" />
      <circle cx="298" cy="196" r="2.8" />
    </g>
    <Corners y={LAYER_Y.bottom} />

    <path
      d="M125 140V198M341 140V198M233 188V246"
      stroke={LINE}
      strokeWidth="1.2"
      strokeDasharray="2 5"
      opacity="0.6"
    />

    {/* Middle layer: matched cells */}
    <g transform={tile(LAYER_Y.middle)}>
      <path d="M0 0H4V4H0Z" fill="#effaff" fillOpacity="0.88" />
      <path d="M1 0H2V1H1ZM0 1H1V2H0ZM3 2H4V3H3ZM2 3H3V4H2Z" fill="#b9ebfb" />
      <path d="M1 2H2V3H1ZM2 1H3V2H2Z" fill="#4fd0f3" />
      <path d="M1 1H2V2H1ZM2 2H3V3H2Z" fill="#8fe0f7" />
      <path
        d="M0 0H4V4H0Z"
        stroke={LINE}
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </g>
    <Corners y={LAYER_Y.middle} />

    <path
      d="M125 70V128M341 70V128M233 118V176"
      stroke={LINE}
      strokeWidth="1.2"
      strokeDasharray="2 5"
      opacity="0.6"
    />

    {/* Top layer: data grid */}
    <g transform={tile(LAYER_Y.top)} stroke={LINE}>
      <path
        d="M0 0H4V4H0Z"
        fill="#f7fdff"
        fillOpacity="0.88"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M1 0V4M2 0V4M3 0V4M0 1H4M0 2H4M0 3H4"
        strokeWidth="1"
        opacity="0.4"
        vectorEffect="non-scaling-stroke"
      />
    </g>
    <path
      d="M206 52L233 64L206 76M233 64L287 64"
      stroke={LINE}
      strokeWidth="1.6"
    />
    <g fill={LINE}>
      <circle cx="206" cy="52" r="3" />
      <circle cx="233" cy="64" r="3.4" />
      <circle cx="206" cy="76" r="3" />
      <circle cx="287" cy="64" r="3" />
    </g>
    <Corners y={LAYER_Y.top} />
    <Dot x={233} y={16} />
  </svg>
);

export default AlgorithmLayers;
