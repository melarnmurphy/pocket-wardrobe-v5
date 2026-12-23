interface TrendSparklineProps {
  values: number[];
  status?: string | null;
}

const WIDTH = 180;
const HEIGHT = 48;
const PADDING = 4;

/** Thirty days of a trend as one line. Oxblood is climbing, stone is fading and ink is steady. */
export function TrendSparkline({ values, status }: TrendSparklineProps) {
  if (values.length < 2) {
    return <p className="text-meta text-ink-meta">Not enough days recorded to draw a line yet.</p>;
  }

  const min = Math.min(...values);
  const range = Math.max(...values) - min || 1;
  const step = (WIDTH - PADDING * 2) / (values.length - 1);

  const points = values
    .map((value, index) => {
      const x = PADDING + index * step;
      const y = HEIGHT - PADDING - ((value - min) / range) * (HEIGHT - PADDING * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`The last 30 days, ${describeChange(values)}`}
      className={`h-12 w-full border-b border-line ${strokeClass(status)}`}
    >
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        points={points}
      />
    </svg>
  );
}

function describeChange(values: number[]) {
  const change = values[values.length - 1] - values[0];
  if (change === 0) return "ending where it began";
  return change > 0 ? "ending higher than it began" : "ending lower than it began";
}

function strokeClass(status?: string | null) {
  if (status === "emerging" || status === "rising" || status === "dominant") return "text-oxblood";
  if (status === "cooling") return "text-stone";
  return "text-ink";
}
