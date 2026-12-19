import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AnimatedCityMap } from "../components/AnimatedCityMap";
import { RouteWiseLogoMark } from "../components/RouteWiseLogo";
import { COLORS, FONTS } from "../lib/theme";

export const Scene6Closing: React.FC<{ durationFrames: number }> = ({ durationFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = interpolate(frame, [0, 22], [0, 1], { extrapolateRight: "clamp" });
  const h1 = spring({ frame: frame - 18, fps, config: { damping: 20, stiffness: 105 } });
  const h2 = spring({ frame: frame - 42, fps, config: { damping: 20, stiffness: 105 } });
  const brand = spring({ frame: frame - 80, fps, config: { damping: 18, stiffness: 110 } });

  const finalFade = interpolate(frame, [durationFrames - 28, durationFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill style={{ background: COLORS.bgDeep, opacity: enter * finalFade }}>
      <AnimatedCityMap
        dimmed={0.58}
        zoomFrom={1.08}
        zoomTo={1.0}
        totalFrames={durationFrames}
      />

      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          padding: "0 120px 60px 120px",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            maxWidth: 1420,
          }}
        >
          {/* Logo Mark */}
          <div style={{ marginBottom: 34 }}>
            <RouteWiseLogoMark size={84} startFrame={6} durationFrames={30} />
          </div>

          {/* Main Headline */}
          <div
            style={{
              fontFamily: FONTS.sans,
              fontSize: 68,
              fontWeight: 600,
              letterSpacing: "-0.04em",
              lineHeight: 1.06,
              color: COLORS.ink,
              textTransform: "uppercase",
              opacity: interpolate(frame, [18, 40], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              }),
              transform: `translateY(${(1 - h1) * 26}px)`,
            }}
          >
            Every journey has
          </div>
          <div
            style={{
              fontFamily: FONTS.serifItalic,
              fontStyle: "italic",
              fontSize: 118,
              fontWeight: 400,
              letterSpacing: "-0.015em",
              lineHeight: 1.0,
              color: COLORS.emeraldSoft,
              marginTop: 4,
              opacity: interpolate(frame, [42, 66], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              }),
              transform: `translateY(${(1 - h2) * 28}px)`,
              textShadow: "0 0 60px rgba(16,185,129,0.28)",
            }}
          >
            a better way.
          </div>

          {/* Subheadline pill */}
          <div
            style={{
              marginTop: 46,
              padding: "16px 34px",
              borderRadius: 999,
              background: "rgba(10, 12, 18, 0.78)",
              border: `1px solid ${COLORS.hairlineStrong}`,
              backdropFilter: "blur(18px)",
              opacity: interpolate(frame, [80, 106], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              }),
              transform: `translateY(${(1 - brand) * 20}px)`,
            }}
          >
            <span
              style={{
                fontFamily: FONTS.mono,
                fontSize: 19,
                fontWeight: 500,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: COLORS.ink,
              }}
            >
              <span style={{ color: COLORS.emeraldSoft, fontWeight: 600 }}>RouteWise</span>
              <span style={{ color: COLORS.inkMuted, margin: "0 14px" }}>—</span>
              Intelligence for a greener way to move
            </span>
          </div>

          {/* Clean provenance footer */}
          <div
            style={{
              marginTop: 52,
              display: "flex",
              alignItems: "center",
              gap: 20,
              fontFamily: FONTS.mono,
              fontSize: 13,
              letterSpacing: "0.08em",
              color: COLORS.inkMuted,
              opacity: interpolate(frame, [108, 134], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              }),
            }}
          >
            <span>OpenStreetMap · OpenFreeMap</span>
            <span>•</span>
            <span>Reclaim City Transit API</span>
            <span>•</span>
            <span>Google Routes API</span>
            <span>•</span>
            <span>Transparent WTW Accounting</span>
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
