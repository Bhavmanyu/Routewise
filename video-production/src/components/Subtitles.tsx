import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, FONTS } from "../lib/theme";

export interface SubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export const Subtitles: React.FC<{ cues: SubtitleCue[] }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const active = cues.find((c) => t >= c.startSec - 0.08 && t <= c.endSec + 0.18);
  if (!active) return null;

  const fadeIn = interpolate(t, [active.startSec - 0.08, active.startSec + 0.14], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const fadeOut = interpolate(t, [active.endSec - 0.12, active.endSec + 0.18], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const opacity = Math.min(fadeIn, fadeOut);
  const y = interpolate(fadeIn, [0, 1], [8, 0]);

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 44,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        zIndex: 80,
      }}
    >
      <div
        style={{
          maxWidth: 1180,
          padding: "13px 28px",
          borderRadius: 999,
          background: "rgba(9, 10, 14, 0.80)",
          border: "1px solid rgba(255, 255, 255, 0.12)",
          backdropFilter: "blur(18px)",
          boxShadow: "0 18px 46px rgba(0, 0, 0, 0.65)",
          opacity,
          transform: `translateY(${y}px)`,
        }}
      >
        <p
          style={{
            margin: 0,
            fontFamily: FONTS.sans,
            fontSize: 25,
            fontWeight: 500,
            letterSpacing: "-0.01em",
            lineHeight: 1.32,
            color: "#FAFAFA",
            textAlign: "center",
          }}
        >
          {active.text}
        </p>
      </div>
    </div>
  );
};
