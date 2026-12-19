import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, FONTS } from "../lib/theme";

export const RouteWiseLogoMark: React.FC<{
  size?: number;
  startFrame?: number;
  durationFrames?: number;
}> = ({ size = 76, startFrame = 0, durationFrames = 26 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const f = Math.max(0, frame - startFrame);
  const path1Progress = interpolate(f, [0, durationFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const path2Progress = interpolate(f, [6, durationFrames + 6], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
  const p1 = easeOut(path1Progress);
  const p2 = easeOut(path2Progress);

  const dotScale = spring({
    frame: f - 14,
    fps,
    config: { damping: 14, stiffness: 180 },
  });

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      style={{ overflow: "visible" }}
    >
      {/* Subtle halo behind emerald endpoint */}
      <circle
        cx="23.5"
        cy="7.5"
        r="5.2"
        fill={COLORS.emerald}
        opacity={0.18 * dotScale}
      />
      <path
        d="M4 20.5C9.5 20.5 11.5 7.5 18 7.5H24"
        stroke="#FAFAFA"
        strokeWidth="2.1"
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray={1}
        strokeDashoffset={1 - p1}
      />
      <path
        d="M4 13.5C10 13.5 12.5 20.5 24 20.5"
        stroke={COLORS.emerald}
        strokeWidth="2"
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray={1}
        strokeDashoffset={1 - p2}
      />
      <circle
        cx="4.5"
        cy="20.5"
        r="2.2"
        fill={COLORS.bg}
        stroke="#FAFAFA"
        strokeWidth="1.6"
        opacity={interpolate(f, [0, 8], [0, 1], { extrapolateRight: "clamp" })}
      />
      <circle
        cx="23.5"
        cy="7.5"
        r={2.4 * Math.max(0, Math.min(1.15, dotScale))}
        fill={COLORS.emeraldSoft}
      />
    </svg>
  );
};

export const RouteWiseWordmark: React.FC<{
  size?: number;
  startFrame?: number;
  showTagline?: boolean;
}> = ({ size = 72, startFrame = 0, showTagline = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const f = Math.max(0, frame - startFrame);
  const s = spring({ frame: f, fps, config: { damping: 18, stiffness: 120 } });
  const opacity = interpolate(f, [0, 16], [0, 1], { extrapolateRight: "clamp" });

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 18,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: size * 0.3,
          opacity,
          transform: `translateY(${(1 - s) * 18}px)`,
        }}
      >
        <RouteWiseLogoMark size={size * 1.08} startFrame={startFrame} />
        <span
          style={{
            fontFamily: FONTS.sans,
            fontSize: size,
            fontWeight: 600,
            letterSpacing: "-0.04em",
            color: COLORS.ink,
            lineHeight: 1,
          }}
        >
          Route<span style={{ color: COLORS.emeraldSoft }}>Wise</span>
        </span>
      </div>
      {showTagline && (
        <div
          style={{
            fontFamily: FONTS.mono,
            fontSize: 16,
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: COLORS.inkSecondary,
            opacity: interpolate(f, [14, 30], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
          }}
        >
          Multimodal Urban Mobility Intelligence
        </div>
      )}
    </div>
  );
};
