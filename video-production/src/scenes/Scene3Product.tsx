import React from "react";
import { AbsoluteFill, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { BrowserFrame } from "../components/BrowserFrame";
import { BackdropGrid, ChapterBadge, DataBadge } from "../components/SceneChrome";
import { COLORS, FONTS } from "../lib/theme";
import type { DemoData } from "../types/demo";

export const Scene3Product: React.FC<{
  durationFrames: number;
  data: DemoData;
}> = ({ durationFrames, data }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = interpolate(frame, [0, 18], [0, 1], { extrapolateRight: "clamp" });
  const exit = interpolate(frame, [durationFrames - 16, durationFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Sub-scene splits inside Scene 3 (~21.9s = 657 frames), kept strictly <= each clip length
  const fOverviewEnd = Math.round(durationFrames * 0.29);   // ~6.3s (clip: 8.0s)
  const fPlannerEnd = Math.round(durationFrames * 0.755);   // ~10.2s (clip: 10.5s)
  const fLiveLen = durationFrames - fPlannerEnd;            // ~5.4s (clip: 6.0s)

  const calloutOp = (start: number, end: number) =>
    Math.min(
      interpolate(frame, [start, start + 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
      interpolate(frame, [end - 12, end], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
    );

  const frameSpring = spring({ frame, fps, config: { damping: 22, stiffness: 110 } });

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 75% 22%, rgba(79,142,247,0.12) 0%, ${COLORS.bg} 45%, #06070A 100%)`,
        opacity: enter * exit,
      }}
    >
      <BackdropGrid opacity={0.42} />
      <ChapterBadge index="02" label="The Product · Live Walkthrough" accent="blue" />

      {/* Top-right context stats pill */}
      <div
        style={{
          position: "absolute",
          top: 40,
          right: 52,
          display: "flex",
          alignItems: "center",
          gap: 12,
          zIndex: 60,
        }}
      >
        <DataBadge
          label={`${data.health.totalSystems} Networks · ${data.health.liveSystems} Live GPS`}
          tone="live"
        />
        <DataBadge
          label={`${data.health.gtfsFeeds} GTFS Feeds`}
          tone="scheduled"
        />
      </div>

      {/* Main Browser Showcase */}
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          paddingTop: 48,
          paddingBottom: 68,
          transform: `translateY(${(1 - frameSpring) * 26}px) scale(${0.96 + frameSpring * 0.04})`,
        }}
      >
        {/* Beat 3A: Landing Overview */}
        <Sequence from={0} durationInFrames={fOverviewEnd}>
          <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <BrowserFrame
              videoFile="01-overview.mp4"
              urlLabel="routewise.app / overview"
              badgeText="Live Product"
              badgeTone="live"
              zoomFrom={1.0}
              zoomTo={1.05}
              durationFrames={fOverviewEnd}
              frameWidth={1456}
              frameHeight={863}
            />
          </div>
        </Sequence>

        {/* Beat 3B: Multimodal Journey Planner */}
        <Sequence from={fOverviewEnd} durationInFrames={fPlannerEnd - fOverviewEnd}>
          <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <BrowserFrame
              videoFile="02-planner.mp4"
              urlLabel={`routewise.app / plan · ${data.corridor.from} → ${data.corridor.to}`}
              badgeText="Multimodal"
              badgeTone="scheduled"
              zoomFrom={1.0}
              zoomTo={1.035}
              origin="0% 42%"
              durationFrames={fPlannerEnd - fOverviewEnd}
              frameWidth={1456}
              frameHeight={863}
            />
          </div>
        </Sequence>

        {/* Beat 3C: Live Bus Radar or Coverage */}
        <Sequence from={fPlannerEnd} durationInFrames={fLiveLen}>
          <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <BrowserFrame
              videoFile="03-live-radar.mp4"
              urlLabel={`routewise.app / live · ${data.liveRadar.city}`}
              badgeText={
                data.liveRadar.busCount > 0 && !data.liveRadar.feedIsStale
                  ? `Live · ${data.liveRadar.busCount} Buses`
                  : "Transit Coverage"
              }
              badgeTone={
                data.liveRadar.busCount > 0 && !data.liveRadar.feedIsStale
                  ? "live"
                  : "scheduled"
              }
              zoomFrom={1.0}
              zoomTo={1.03}
              origin="0% 45%"
              durationFrames={fLiveLen}
              frameWidth={1456}
              frameHeight={863}
            />
          </div>
        </Sequence>
      </AbsoluteFill>

      {/* Subtle floating side callouts */}
      {frame < fOverviewEnd && (
        <FloatingCallout
          opacity={calloutOp(16, fOverviewEnd - 6)}
          eyebrow="Landing Experience"
          title="Honest data provenance from frame one."
          side="right"
        />
      )}
      {frame >= fOverviewEnd && frame < fPlannerEnd && (
        <FloatingCallout
          opacity={calloutOp(fOverviewEnd + 16, fPlannerEnd - 6)}
          eyebrow={`${data.corridor.city} Corridor`}
          title={`${data.corridor.from} → ${data.corridor.to}`}
          side="right"
        />
      )}
      {frame >= fPlannerEnd && (
        <FloatingCallout
          opacity={calloutOp(fPlannerEnd + 10, durationFrames - 6)}
          eyebrow="Live Radar"
          title={
            data.liveRadar.busCount > 0
              ? `${data.liveRadar.busCount}+ live GPS buses tracked in ${data.liveRadar.city}.`
              : "Real schedules & feed licences."
          }
          side="right"
        />
      )}
    </AbsoluteFill>
  );
};

const FloatingCallout: React.FC<{
  opacity: number;
  eyebrow: string;
  title: string;
  side?: "left" | "right";
}> = ({ opacity, eyebrow, title, side = "right" }) => (
  <div
    style={{
      position: "absolute",
      bottom: 138,
      [side]: 64,
      padding: "14px 22px",
      borderRadius: 18,
      background: "rgba(9, 11, 16, 0.88)",
      border: `1px solid ${COLORS.hairlineStrong}`,
      backdropFilter: "blur(18px)",
      boxShadow: "0 20px 50px rgba(0,0,0,0.65)",
      opacity,
      zIndex: 70,
    }}
  >
    <div
      style={{
        fontFamily: FONTS.mono,
        fontSize: 11,
        letterSpacing: "0.14em",
        textTransform: "uppercase",
        color: COLORS.emeraldSoft,
        marginBottom: 4,
      }}
    >
      {eyebrow}
    </div>
    <div
      style={{
        fontFamily: FONTS.sans,
        fontSize: 19,
        fontWeight: 600,
        color: COLORS.ink,
        letterSpacing: "-0.02em",
      }}
    >
      {title}
    </div>
  </div>
);
