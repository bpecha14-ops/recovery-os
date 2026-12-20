"use client";

/**
 * Widget error state — plain text inside the frame, no site chrome. A
 * host page embedding the widget should never see a blank frame.
 */

export default function WidgetError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div
      style={{
        fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
        padding: 16,
        fontSize: 14,
        lineHeight: 1.5,
        minHeight: "100vh",
        margin: 0,
      }}
    >
      <p style={{ margin: 0, fontWeight: 600 }}>The CivicClaim widget could not load this list.</p>
      <p style={{ margin: "6px 0 10px", color: "#475569" }}>
        Nothing was sent anywhere. Try again, or open the full catalog at{" "}
        <a href="https://civicclaim.tech/coverage" target="_blank" rel="noopener noreferrer">
          civicclaim.tech/coverage
        </a>
        .
      </p>
      <button
        type="button"
        onClick={reset}
        style={{
          font: "inherit",
          borderRadius: 999,
          border: "1px solid #e2e8f0",
          background: "transparent",
          padding: "3px 10px",
          cursor: "pointer",
        }}
      >
        Try again
      </button>
    </div>
  );
}
