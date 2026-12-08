/**
 * RifqaLogo — Clean text-only brand logo
 */
export default function RifqaLogo({ size = 32, layout = "horizontal", className = "" }) {
  const isHorizontal = layout === "horizontal";

  return (
    <div
      className={className || undefined}
      style={{ display: "inline-flex", alignItems: "center", userSelect: "none", gap: isHorizontal ? 10 : 4 }}
      role="img"
      aria-label="RIFQA رفقاء"
    >
      <div style={{ display: "flex", flexDirection: isHorizontal ? "row" : "column", alignItems: isHorizontal ? "baseline" : "center", gap: isHorizontal ? 8 : 2 }}>
        <span
          style={{
            fontFamily: "'Space Grotesk', 'Inter', sans-serif",
            fontSize: isHorizontal ? size * 0.72 : size * 0.8,
            fontWeight: 800,
            letterSpacing: "-0.03em",
            color: "var(--lp-text, #0F172A)",
            lineHeight: 1,
          }}
        >
          RIFQA
        </span>
        <span
          style={{
            fontSize: isHorizontal ? size * 0.36 : size * 0.4,
            fontWeight: 700,
            color: "var(--lp-accent-l, #2563EB)",
            letterSpacing: "0.04em",
            lineHeight: 1,
          }}
        >
          رفقاء
        </span>
      </div>
    </div>
  );
}
