import React from "react";
import { AbsoluteFill, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { ArrowRight, Bus, Car, Users } from "lucide-react";
import { BrowserFrame } from "../components/BrowserFrame";
import { BackdropGrid, ChapterBadge, DataBadge } from "../components/SceneChrome";
import { COLORS, FONTS } from "../lib/theme";
import type { DemoData } from "../types/demo";

export const Scene4Impact: React.FC<{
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

  // First ~52%: Cinematic counterfactual motion graphic; last ~48%: Real /impact page capture!
  const graphicFrames = Math.round(durationFrames * 0.54);
  const captureFrames = durationFrames - graphicFrames;

  const b = data.busVsCars;
  const carCount = Math.min(24, Math.round(b.equivalentCarJourneys));
  const reductionPct = Math.round(
    ((b.singleCarsKg - b.singleBusKg) / Math.max(0.1, b.singleCarsKg)) * 100
  );

  // Animate cars appearing (0..60), then compressing visually toward bus highlight (115..170)
  const collapse = interpolate(frame, [105, 165], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const easeCollapse = 1 - Math.pow(1 - collapse, 3);

  const statCount = interpolate(frame, [45, 120], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const easeStat = 1 - Math.pow(1 - statCount, 3);

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 30% 45%, rgba(16,185,129,0.12) 0%, ${COLORS.bg} 48%, #050709 100%)`,
        opacity: enter * exit,
      }}
    >
      <BackdropGrid opacity={0.45} />
      <ChapterBadge index="03" label="Bus vs. Cars Counterfactual" accent="emerald" />

      <div
        style={{
          position: "absolute",
          top: 40,
          right: 52,
          display: "flex",
          gap: 10,
          zIndex: 60,
        }}
      >
        <DataBadge label="Estimated · Counterfactual Model" tone="estimated" />
        <DataBadge label="WELL_TO_WHEEL Boundary" tone="user" />
      </div>

      {/* Part A: Signature Motion Graphics Wow Moment */}
      <Sequence from={0} durationInFrames={graphicFrames}>
        <AbsoluteFill
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "96px 88px 110px 88px",
            gap: 44,
          }}
        >
          {/* Headline */}
          <div style={{ textAlign: "center", maxWidth: 1380 }}>
            <div
              style={{
                fontFamily: FONTS.sans,
                fontSize: 54,
                fontWeight: 600,
                letterSpacing: "-0.036em",
                color: COLORS.ink,
                lineHeight: 1.08,
              }}
            >
              One city bus with{" "}
              <span style={{ color: COLORS.blueBright }}>{b.busPassengers} passengers</span>{" "}
              <span
                style={{
                  fontFamily: FONTS.serifItalic,
                  fontStyle: "italic",
                  fontWeight: 400,
                  fontSize: 66,
                  color: COLORS.emeraldSoft,
                }}
              >
                vs. {b.equivalentCarJourneys.toFixed(0)} solo-style cars.
              </span>
            </div>
          </div>

          {/* Visual Equivalence Stage */}
          <div
            style={{
              width: "100%",
              maxWidth: 1620,
              padding: "46px 54px",
              borderRadius: 34,
              background: "rgba(13, 15, 22, 0.86)",
              border: `1px solid ${COLORS.hairlineStrong}`,
              boxShadow: "0 44px 100px rgba(0,0,0,0.68)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 42,
            }}
          >
            {/* 20 Car Grid */}
            <div style={{ flex: 1.25 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  marginBottom: 18,
                }}
              >
                <span
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: 13,
                    letterSpacing: "0.12em",
                    textTransform: "uppercase",
                    color: COLORS.amberSoft,
                  }}
                >
                  {b.equivalentCarJourneys.toFixed(1)} Equivalent Car Trips
                </span>
                <span
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: 12,
                    color: COLORS.inkMuted,
                  }}
                >
                  @{b.carOccupancy.toFixed(1)} pax/car · {b.carMileageKmPerL} km/L
                </span>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(5, 1fr)",
                  gap: 14,
                }}
              >
                {Array.from({ length: carCount }).map((_, idx) => {
                  const appear = spring({
                    frame: frame - (6 + idx * 2.1),
                    fps,
                    config: { damping: 16, stiffness: 160 },
                  });
                  const dim = interpolate(easeCollapse, [0, 1], [1, 0.36]);
                  return (
                    <div
                      key={idx}
                      style={{
                        height: 60,
                        borderRadius: 15,
                        background: `rgba(229, 169, 60, ${0.11 * dim + 0.04})`,
                        border: `1px solid rgba(252, 211, 77, ${0.38 * dim + 0.08})`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 8,
                        opacity: Math.min(1, appear),
                        transform: `scale(${0.7 + 0.3 * appear - easeCollapse * 0.06}) translateX(${
                          easeCollapse * (4 - (idx % 5)) * 6
                        }px)`,
                      }}
                    >
                      <Car size={24} color={COLORS.amberSoft} opacity={dim} />
                      <span
                        style={{
                          fontFamily: FONTS.mono,
                          fontSize: 12,
                          color: COLORS.amberSoft,
                          opacity: dim * 0.85,
                        }}
                      >
                        #{String(idx + 1).padStart(2, "0")}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* CO2 Bar for Cars */}
              <div style={{ marginTop: 22 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontFamily: FONTS.mono,
                    fontSize: 13,
                    marginBottom: 8,
                  }}
                >
                  <span style={{ color: COLORS.inkSecondary }}>
                    Est. CO₂e ({b.tripDistanceKm} km, petrol WTW)
                  </span>
                  <span style={{ color: COLORS.amberSoft, fontWeight: 600 }}>
                    {(b.singleCarsKg * easeStat).toFixed(1)} kg CO₂e
                  </span>
                </div>
                <div
                  style={{
                    height: 12,
                    borderRadius: 999,
                    background: "rgba(255,255,255,0.06)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${Math.min(100, easeStat * 100)}%`,
                      height: "100%",
                      borderRadius: 999,
                      background: `linear-gradient(90deg, ${COLORS.amber}, #F87171)`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Arrow Connector */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 10,
                padding: "0 8px",
              }}
            >
              <div
                style={{
                  width: 62,
                  height: 62,
                  borderRadius: 999,
                  background: "rgba(16,185,129,0.16)",
                  border: "1px solid rgba(52,211,153,0.45)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <ArrowRight size={28} color={COLORS.emeraldSoft} />
              </div>
              <span
                style={{
                  fontFamily: FONTS.mono,
                  fontSize: 11,
                  letterSpacing: "0.14em",
                  color: COLORS.inkMuted,
                  textTransform: "uppercase",
                }}
              >
                VS
              </span>
            </div>

            {/* 1 City Bus Hero Block */}
            <div
              style={{
                flex: 0.9,
                padding: "32px 34px",
                borderRadius: 28,
                background: "rgba(79, 142, 247, 0.10)",
                border: `1.5px solid rgba(96, 165, 250, ${0.38 + easeCollapse * 0.42})`,
                boxShadow: `0 0 ${32 + easeCollapse * 40}px rgba(79,142,247,${0.14 + easeCollapse * 0.16})`,
                transform: `scale(${1 + easeCollapse * 0.03})`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                <div
                  style={{
                    width: 88,
                    height: 88,
                    borderRadius: 24,
                    background: "rgba(79,142,247,0.20)",
                    border: "1px solid rgba(96,165,250,0.45)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Bus size={46} color={COLORS.blueBright} />
                </div>
                <div>
                  <div
                    style={{
                      fontFamily: FONTS.sans,
                      fontSize: 36,
                      fontWeight: 600,
                      letterSpacing: "-0.03em",
                      color: COLORS.ink,
                    }}
                  >
                    1 City Bus
                  </div>
                  <div
                    style={{
                      marginTop: 4,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      fontFamily: FONTS.mono,
                      fontSize: 16,
                      color: COLORS.blueBright,
                    }}
                  >
                    <Users size={18} /> {b.busPassengers} passengers (mixed fuel)
                  </div>
                </div>
              </div>

              {/* CO2 Bar for Bus */}
              <div style={{ marginTop: 28 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontFamily: FONTS.mono,
                    fontSize: 13,
                    marginBottom: 8,
                  }}
                >
                  <span style={{ color: COLORS.inkSecondary }}>
                    Est. CO₂e ({b.tripDistanceKm} km, WTW)
                  </span>
                  <span style={{ color: COLORS.emeraldSoft, fontWeight: 600 }}>
                    {(b.singleBusKg * easeStat).toFixed(1)} kg CO₂e
                  </span>
                </div>
                <div
                  style={{
                    height: 12,
                    borderRadius: 999,
                    background: "rgba(255,255,255,0.06)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${Math.max(4, (b.singleBusKg / Math.max(0.1, b.singleCarsKg)) * 100 * easeStat)}%`,
                      height: "100%",
                      borderRadius: 999,
                      background: `linear-gradient(90deg, ${COLORS.blueBright}, ${COLORS.emeraldSoft})`,
                    }}
                  />
                </div>
              </div>

              {/* Key Delta Summary Row */}
              <div
                style={{
                  marginTop: 26,
                  paddingTop: 20,
                  borderTop: `1px solid ${COLORS.hairline}`,
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 18,
                }}
              >
                <div>
                  <div
                    style={{
                      fontFamily: FONTS.mono,
                      fontSize: 11,
                      letterSpacing: "0.1em",
                      color: COLORS.inkMuted,
                      textTransform: "uppercase",
                    }}
                  >
                    Est. CO₂e delta
                  </div>
                  <div
                    style={{
                      fontFamily: FONTS.sans,
                      fontSize: 34,
                      fontWeight: 700,
                      color: COLORS.emeraldSoft,
                      marginTop: 2,
                    }}
                  >
                    –{(b.co2DeltaKg * easeStat).toFixed(1)} kg
                  </div>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 12, color: COLORS.emeraldSoft }}>
                    ~{reductionPct}% lower illustrative
                  </div>
                </div>
                <div>
                  <div
                    style={{
                      fontFamily: FONTS.mono,
                      fontSize: 11,
                      letterSpacing: "0.1em",
                      color: COLORS.inkMuted,
                      textTransform: "uppercase",
                    }}
                  >
                    Fuel spend value
                  </div>
                  <div
                    style={{
                      fontFamily: FONTS.sans,
                      fontSize: 34,
                      fontWeight: 700,
                      color: COLORS.amberSoft,
                      marginTop: 2,
                    }}
                  >
                    ₹{Math.round(b.fuelDeltaInr * easeStat).toLocaleString("en-IN")}
                  </div>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 12, color: COLORS.inkSecondary }}>
                    @₹{b.fuelPriceInrPerL}/L petrol
                  </div>
                </div>
              </div>
            </div>
          </div>

          <p
            style={{
              margin: 0,
              fontFamily: FONTS.mono,
              fontSize: 13,
              color: COLORS.inkMuted,
              letterSpacing: "0.04em",
            }}
          >
            Counterfactual equivalence only — never claimed as observed cars removed from the road. Illustrative India urban WTW factors.
          </p>
        </AbsoluteFill>
      </Sequence>

      {/* Part B: Actual Live Recording of RouteWise /impact Page */}
      <Sequence from={graphicFrames} durationInFrames={captureFrames}>
        <AbsoluteFill
          style={{
            alignItems: "center",
            justifyContent: "center",
            paddingTop: 48,
            paddingBottom: 68,
          }}
        >
          <BrowserFrame
            videoFile="04-impact.mp4"
            urlLabel="routewise.app / impact · Live Interactive Simulator"
            badgeText="Interactive Model"
            badgeTone="estimated"
            zoomFrom={1.0}
            zoomTo={1.05}
            durationFrames={captureFrames}
            frameWidth={1456}
            frameHeight={863}
          />
        </AbsoluteFill>
      </Sequence>
    </AbsoluteFill>
  );
};
