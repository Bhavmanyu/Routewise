import React from "react";
import { interpolate, OffthreadVideo, staticFile, useCurrentFrame } from "remotion";
import { COLORS, FONTS } from "../lib/theme";

export const BrowserFrame: React.FC<{
  videoFile: string;
  urlLabel: string;
  badgeText?: string;
  badgeTone?: "live" | "scheduled" | "estimated";
  zoomFrom?: number;
  zoomTo?: number;
  panXFrom?: number;
  panXTo?: number;
  panYFrom?: number;
  panYTo?: number;
  startFromFrame?: number;
  playbackRate?: number;
  frameWidth?: number;
  frameHeight?: number;
  durationFrames?: number;
  origin?: string;
  muted?: boolean;
}> = ({
  videoFile,
  urlLabel,
  badgeText,
  badgeTone = "live",
  zoomFrom = 1.0,
  zoomTo = 1.045,
  panXFrom = 0,
  panXTo = 0,
  panYFrom = 0,
  panYTo = 0,
  startFromFrame = 0,
  playbackRate = 1,
  frameWidth = 1660,
  frameHeight = 900,
  durationFrames = 240,
  origin = "center center",
  muted = true,
}) => {
  const frame = useCurrentFrame();
  const zoom = interpolate(frame, [0, durationFrames], [zoomFrom, zoomTo], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const panX = interpolate(frame, [0, durationFrames], [panXFrom, panXTo], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const panY = interpolate(frame, [0, durationFrames], [panYFrom, panYTo], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const badgeColors = {
    live: { bg: "rgba(16,185,129,0.18)", text: "#6EE7B7", dot: "#34D399" },
    scheduled: { bg: "rgba(79,142,247,0.18)", text: "#93C5FD", dot: "#60A5FA" },
    estimated: { bg: "rgba(229,169,60,0.18)", text: "#FCD34D", dot: "#E5A93C" },
  }[badgeTone];

  return (
    <div
      style={{
        width: frameWidth,
        height: frameHeight,
        borderRadius: 24,
        overflow: "hidden",
        background: "#0B0C10",
        border: `1px solid ${COLORS.hairlineStrong}`,
        boxShadow:
          "0 48px 120px rgba(0, 0, 0, 0.78), 0 0 0 1px rgba(255,255,255,0.04), inset 0 1px 0 rgba(255,255,255,0.08)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Sleek minimal dark browser chrome */}
      <div
        style={{
          height: 44,
          flexShrink: 0,
          background: "rgba(17, 19, 24, 0.96)",
          borderBottom: `1px solid ${COLORS.hairline}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 18px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ width: 11, height: 11, borderRadius: 999, background: "#3F3F46" }} />
          <span style={{ width: 11, height: 11, borderRadius: 999, background: "#3F3F46" }} />
          <span style={{ width: 11, height: 11, borderRadius: 999, background: "#3F3F46" }} />
        </div>
        <div
          style={{
            padding: "4px 18px",
            borderRadius: 999,
            background: "rgba(255,255,255,0.05)",
            border: "1px solid rgba(255,255,255,0.07)",
            fontFamily: FONTS.mono,
            fontSize: 12,
            color: COLORS.inkSecondary,
            letterSpacing: "0.02em",
          }}
        >
          {urlLabel}
        </div>
        <div style={{ minWidth: 110, display: "flex", justifyContent: "flex-end" }}>
          {badgeText && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "3px 10px",
                borderRadius: 999,
                background: badgeColors.bg,
                fontFamily: FONTS.mono,
                fontSize: 10,
                fontWeight: 600,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: badgeColors.text,
              }}
            >
              <span
                style={{
                  width: 5,
                  height: 5,
                  borderRadius: 999,
                  background: badgeColors.dot,
                }}
              />
              {badgeText}
            </span>
          )}
        </div>
      </div>

      {/* Recorded 1920x1080 real app viewport */}
      <div
        style={{
          flex: 1,
          position: "relative",
          overflow: "hidden",
          background: "#09090B",
        }}
      >
        <OffthreadVideo
          src={staticFile(`captures/${videoFile}`)}
          startFrom={startFromFrame}
          playbackRate={playbackRate}
          muted={muted}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: "top left",
            transform: `scale(${zoom}) translate(${panX}%, ${panY}%)`,
            transformOrigin: origin,
          }}
        />
      </div>
    </div>
  );
};
