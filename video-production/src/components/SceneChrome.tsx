import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { COLORS, FONTS } from "../lib/theme";

export const BackdropGrid: React.FC<{ opacity?: number }> = ({ opacity = 0.55 }) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      pointerEvents: "none",
      opacity,
      backgroundImage:
        "radial-gradient(rgba(255,255,255,0.09) 1px, transparent 0)",
      backgroundSize: "34px 34px",
    }}
  />
);

export const ChapterBadge: React.FC<{
  index: string;
  label: string;
  accent?: "emerald" | "blue" | "amber";
  startFrame?: number;
}> = ({ index, label, accent = "emerald", startFrame = 4 }) => {
  const frame = useCurrentFrame();
  const f = Math.max(0, frame - startFrame);
  const opacity = interpolate(f, [0, 14], [0, 1], { extrapolateRight: "clamp" });
  const x = interpolate(f, [0, 14], [-10, 0], { extrapolateRight: "clamp" });
  const dotColor =
    accent === "blue"
      ? COLORS.blueBright
      : accent === "amber"
      ? COLORS.amberSoft
      : COLORS.emeraldSoft;

  return (
    <div
      style={{
        position: "absolute",
        top: 40,
        left: 52,
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "8px 18px",
        borderRadius: 999,
        background: "rgba(10, 12, 17, 0.78)",
        border: `1px solid ${COLORS.hairline}`,
        backdropFilter: "blur(14px)",
        opacity,
        transform: `translateX(${x}px)`,
        zIndex: 60,
      }}
    >
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: 999,
          background: dotColor,
          boxShadow: `0 0 12px ${dotColor}`,
        }}
      />
      <span
        style={{
          fontFamily: FONTS.mono,
          fontSize: 13,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          color: COLORS.inkSecondary,
        }}
      >
        <span style={{ color: dotColor, marginRight: 8 }}>{index}</span>
        {label}
      </span>
    </div>
  );
};

export const DataBadge: React.FC<{
  label: string;
  tone?: "live" | "scheduled" | "estimated" | "user";
}> = ({ label, tone = "estimated" }) => {
  const styles = {
    live: {
      bg: "rgba(16,185,129,0.14)",
      border: "rgba(52,211,153,0.4)",
      text: "#6EE7B7",
      dot: "#34D399",
    },
    scheduled: {
      bg: "rgba(79,142,247,0.14)",
      border: "rgba(96,165,250,0.4)",
      text: "#93C5FD",
      dot: "#60A5FA",
    },
    estimated: {
      bg: "rgba(229,169,60,0.14)",
      border: "rgba(252,211,77,0.38)",
      text: "#FCD34D",
      dot: "#E5A93C",
    },
    user: {
      bg: "rgba(255,255,255,0.07)",
      border: "rgba(255,255,255,0.18)",
      text: "#E4E4E7",
      dot: "#A1A1AA",
    },
  }[tone];

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 7,
        padding: "5px 12px",
        borderRadius: 999,
        background: styles.bg,
        border: `1px solid ${styles.border}`,
        fontFamily: FONTS.mono,
        fontSize: 12,
        fontWeight: 500,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
        color: styles.text,
      }}
    >
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: 999,
          background: styles.dot,
        }}
      />
      {label}
    </span>
  );
};
