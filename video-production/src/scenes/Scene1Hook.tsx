import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AnimatedCityMap } from "../components/AnimatedCityMap";
import { RouteWiseWordmark } from "../components/RouteWiseLogo";
import { COLORS, FONTS } from "../lib/theme";

export const Scene1Hook: React.FC<{ durationFrames: number }> = ({ durationFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const line1Spring = spring({ frame: frame - 8, fps, config: { damping: 20, stiffness: 110 } });
  const line2Spring = spring({ frame: frame - 26, fps, config: { damping: 20, stiffness: 110 } });

  // Fade headline slightly up & out as logo sweeps in at frame ~120 (4.0s)
  const headlineOut = interpolate(frame, [118, 146], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const headlineShiftOut = interpolate(frame, [118, 146], [0, -34], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Scene exit cross-fade
  const sceneExit = interpolate(frame, [durationFrames - 18, durationFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const eyebrowOpacity = interpolate(frame, [0, 18], [0, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ background: COLORS.bgDeep, opacity: sceneExit }}>
      <AnimatedCityMap
        dimmed={interpolate(frame, [0, 30, 120, 155], [0.45, 0.92, 0.92, 0.62], {
          extrapolateRight: "clamp",
        })}
        zoomFrom={1.0}
        zoomTo={1.09}
        totalFrames={durationFrames}
      />

      {/* Eyebrow badge */}
      <div
        style={{
          position: "absolute",
          top: 54,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          opacity: eyebrowOpacity * headlineOut,
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 20px",
            borderRadius: 999,
            background: "rgba(10, 12, 18, 0.72)",
            border: `1px solid ${COLORS.hairlineStrong}`,
            backdropFilter: "blur(12px)",
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 999,
              background: COLORS.emeraldSoft,
              boxShadow: `0 0 12px ${COLORS.emerald}`,
            }}
          />
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: 13,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: COLORS.inkSecondary,
            }}
          >
            Urban Mobility · India
          </span>
        </div>
      </div>

      {/* Hook Headline */}
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          padding: "0 130px",
          opacity: headlineOut,
          transform: `translateY(${headlineShiftOut}px)`,
        }}
      >
        <div style={{ textAlign: "center", maxWidth: 1460 }}>
          <div
            style={{
              fontFamily: FONTS.sans,
              fontSize: 64,
              fontWeight: 600,
              letterSpacing: "-0.038em",
              lineHeight: 1.08,
              color: COLORS.ink,
              textTransform: "uppercase",
              opacity: interpolate(frame, [8, 28], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              }),
              transform: `translateY(${(1 - line1Spring) * 28}px)`,
              textShadow: "0 12px 40px rgba(0,0,0,0.7)",
            }}
          >
            What if the smartest way home
          </div>
          <div
            style={{
              marginTop: 14,
              fontFamily: FONTS.serifItalic,
              fontStyle: "italic",
              fontSize: 122,
              fontWeight: 400,
              letterSpacing: "-0.015em",
              lineHeight: 0.98,
              color: COLORS.emeraldSoft,
              opacity: interpolate(frame, [26, 48], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              }),
              transform: `translateY(${(1 - line2Spring) * 32}px)`,
              textShadow: "0 0 60px rgba(16,185,129,0.28), 0 12px 32px rgba(0,0,0,0.7)",
            }}
          >
            wasn&apos;t driving?
          </div>
        </div>
      </AbsoluteFill>

      {/* Logo Reveal */}
      {frame >= 122 && (
        <AbsoluteFill
          style={{
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              padding: "46px 76px",
              borderRadius: 36,
              background: "rgba(9, 11, 16, 0.70)",
              border: `1px solid ${COLORS.hairlineStrong}`,
              backdropFilter: "blur(24px)",
              boxShadow: "0 40px 100px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255,255,255,0.06)",
              opacity: interpolate(frame, [122, 140], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              }),
              transform: `scale(${interpolate(frame, [122, 152], [0.94, 1.0], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              })})`,
            }}
          >
            <RouteWiseWordmark size={96} startFrame={126} showTagline />
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
