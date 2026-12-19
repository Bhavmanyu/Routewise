import React from "react";
import { AbsoluteFill, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CheckCircle2, Footprints, GitBranch, Leaf, Sparkles, Timer, Wallet } from "lucide-react";
import { BrowserFrame } from "../components/BrowserFrame";
import { BackdropGrid, ChapterBadge, DataBadge } from "../components/SceneChrome";
import { COLORS, FONTS } from "../lib/theme";
import type { DemoData } from "../types/demo";

const PRESETS = [
  { id: "BALANCED", label: "Balanced", time: 40, cost: 30, env: 30, color: COLORS.ink },
  { id: "FASTEST", label: "Fastest", time: 80, cost: 10, env: 10, color: COLORS.blueBright },
  { id: "CHEAPEST", label: "Cheapest", time: 15, cost: 75, env: 10, color: COLORS.amberSoft },
  { id: "GREENEST", label: "Greenest", time: 15, cost: 15, env: 70, color: COLORS.emeraldSoft },
];

export const Scene5Intelligence: React.FC<{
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

  // First ~60%: Rich Animated Comparison Matrix from REAL /api/plan JSON;
  // Last ~40%: Real RouteWise /plan priority-switching recording!
  const matrixFrames = Math.round(durationFrames * 0.62);
  const clipFrames = durationFrames - matrixFrames;

  // Cycle active priority preset inside the matrix portion with smooth interpolated weights!
  const stepDur = Math.max(1, (matrixFrames - 24) / 4);
  const rawStep = Math.min(3.999, Math.max(0, frame / stepDur));
  const step = Math.floor(rawStep);
  const activePreset = PRESETS[step];
  const prevPreset = PRESETS[Math.max(0, step - 1)];
  const stepLocalF = frame - step * stepDur;
  const weightLerp = interpolate(stepLocalF, [0, 14], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const easeWeight = 1 - Math.pow(1 - weightLerp, 3);
  const curTimeW = prevPreset.time + (activePreset.time - prevPreset.time) * easeWeight;
  const curCostW = prevPreset.cost + (activePreset.cost - prevPreset.cost) * easeWeight;
  const curEnvW = prevPreset.env + (activePreset.env - prevPreset.env) * easeWeight;

  const rows = data.journeys.slice(0, 4);

  const pickWinnerId = (presetId: string) => {
    if (rows.length === 0) return null;
    if (presetId === "FASTEST") {
      return [...rows].sort((a, b) => a.durationMin - b.durationMin)[0]?.id;
    }
    if (presetId === "GREENEST") {
      const withCo2 = rows.filter((r) => r.co2Kg !== null);
      if (withCo2.length) {
        return [...withCo2].sort((a, b) => (a.co2Kg ?? 99) - (b.co2Kg ?? 99))[0]?.id;
      }
    }
    if (presetId === "CHEAPEST") {
      const withFare = rows.filter((r) => r.fareInr !== null);
      if (withFare.length) {
        return [...withFare].sort((a, b) => (a.fareInr ?? 9999) - (b.fareInr ?? 9999))[0]?.id;
      }
    }
    return rows.find((r) => r.categoryTags.includes("BEST_BALANCED"))?.id ?? rows[0]?.id;
  };
  const winnerId = pickWinnerId(activePreset.id);

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 70% 60%, rgba(16,185,129,0.10) 0%, ${COLORS.bg} 48%, #06070A 100%)`,
        opacity: enter * exit,
      }}
    >
      <BackdropGrid opacity={0.44} />
      <ChapterBadge index="04" label="Deterministic Recommendation Engine" accent="emerald" />

      <div
        style={{
          position: "absolute",
          top: 40,
          right: 52,
          zIndex: 60,
        }}
      >
        <DataBadge label="Multi-Objective Scoring · No Hallucinations" tone="live" />
      </div>

      {/* Part A: Animated Comparison Matrix with REAL route results */}
      <Sequence from={0} durationInFrames={matrixFrames}>
        <AbsoluteFill
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "96px 88px 110px 88px",
            gap: 28,
          }}
        >
          {/* Header + Priority Switcher */}
          <div
            style={{
              width: "100%",
              maxWidth: 1680,
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "space-between",
              gap: 32,
            }}
          >
            <div>
              <h2
                style={{
                  margin: 0,
                  fontFamily: FONTS.sans,
                  fontSize: 48,
                  fontWeight: 600,
                  letterSpacing: "-0.036em",
                  color: COLORS.ink,
                }}
              >
                Every option, ranked by{" "}
                <span
                  style={{
                    fontFamily: FONTS.serifItalic,
                    fontStyle: "italic",
                    fontWeight: 400,
                    fontSize: 60,
                    color: COLORS.emeraldSoft,
                  }}
                >
                  your priority.
                </span>
              </h2>
              <p
                style={{
                  margin: "8px 0 0 0",
                  fontFamily: FONTS.mono,
                  fontSize: 14,
                  color: COLORS.inkSecondary,
                }}
              >
                REAL ROUTE COMPARISON · {data.corridor.from} → {data.corridor.to} ({data.corridor.city})
              </p>
            </div>

            {/* Active Priority Pill Switcher */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: 6,
                borderRadius: 999,
                background: "rgba(255,255,255,0.04)",
                border: `1px solid ${COLORS.hairlineStrong}`,
              }}
            >
              {PRESETS.map((p) => {
                const isActive = p.id === activePreset.id;
                return (
                  <div
                    key={p.id}
                    style={{
                      padding: "10px 22px",
                      borderRadius: 999,
                      background: isActive ? p.color : "transparent",
                      color: isActive ? "#09090B" : COLORS.inkSecondary,
                      fontFamily: FONTS.sans,
                      fontSize: 15,
                      fontWeight: isActive ? 700 : 500,
                      letterSpacing: "-0.01em",
                    }}
                  >
                    {p.label}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Weight Bars */}
          <div
            style={{
              width: "100%",
              maxWidth: 1680,
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: 20,
              padding: "18px 26px",
              borderRadius: 20,
              background: "rgba(15, 17, 24, 0.85)",
              border: `1px solid ${COLORS.hairline}`,
            }}
          >
            {[
              { label: "Time Weight", value: Math.round(curTimeW), color: COLORS.blueBright },
              { label: "Cost Weight", value: Math.round(curCostW), color: COLORS.amberSoft },
              { label: "Carbon Weight", value: Math.round(curEnvW), color: COLORS.emeraldSoft },
            ].map((w) => (
              <div key={w.label}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontFamily: FONTS.mono,
                    fontSize: 12,
                    marginBottom: 8,
                    color: COLORS.inkSecondary,
                  }}
                >
                  <span>{w.label}</span>
                  <span style={{ color: w.color, fontWeight: 600 }}>{w.value}%</span>
                </div>
                <div
                  style={{
                    height: 8,
                    borderRadius: 999,
                    background: "rgba(255,255,255,0.07)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${w.value}%`,
                      height: "100%",
                      borderRadius: 999,
                      background: w.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Comparison Table */}
          <div
            style={{
              width: "100%",
              maxWidth: 1680,
              borderRadius: 26,
              background: "rgba(13, 15, 22, 0.88)",
              border: `1px solid ${COLORS.hairlineStrong}`,
              overflow: "hidden",
              boxShadow: "0 40px 90px rgba(0,0,0,0.65)",
            }}
          >
            {/* Header Row */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "2.1fr 0.9fr 1.0fr 1.05fr 0.75fr 0.85fr 1.15fr",
                padding: "16px 28px",
                borderBottom: `1px solid ${COLORS.hairline}`,
                fontFamily: FONTS.mono,
                fontSize: 12,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: COLORS.inkMuted,
              }}
            >
              <span>Option</span>
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Timer size={14} /> Time
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Wallet size={14} /> Fare / Cost
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Leaf size={14} /> CO₂e / pax
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <GitBranch size={14} /> Transf.
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Footprints size={14} /> Walk
              </span>
              <span style={{ textAlign: "right" }}>Status</span>
            </div>

            {rows.map((r, idx) => {
              const s = spring({
                frame: frame - (10 + idx * 7),
                fps,
                config: { damping: 19, stiffness: 130 },
              });
              const isWinner = r.id === winnerId;
              return (
                <div
                  key={r.id}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "2.1fr 0.9fr 1.0fr 1.05fr 0.75fr 0.85fr 1.15fr",
                    alignItems: "center",
                    padding: "20px 28px",
                    borderBottom:
                      idx < rows.length - 1 ? `1px solid ${COLORS.hairline}` : "none",
                    background: isWinner
                      ? "linear-gradient(90deg, rgba(16,185,129,0.14) 0%, rgba(16,185,129,0.04) 100%)"
                      : "transparent",
                    borderLeft: isWinner
                      ? `4px solid ${COLORS.emeraldSoft}`
                      : "4px solid transparent",
                    opacity: Math.min(1, s),
                    transform: `translateY(${(1 - s) * 14}px)`,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontFamily: FONTS.sans,
                        fontSize: 21,
                        fontWeight: 600,
                        color: COLORS.ink,
                      }}
                    >
                      {r.title}
                    </div>
                    <div
                      style={{
                        marginTop: 2,
                        fontFamily: FONTS.mono,
                        fontSize: 12,
                        color: COLORS.inkMuted,
                      }}
                    >
                      {r.providerLabel}
                      {r.distanceKm !== null ? ` · ${r.distanceKm} km` : ""}
                    </div>
                  </div>

                  <div
                    style={{
                      fontFamily: FONTS.mono,
                      fontSize: 20,
                      fontWeight: 600,
                      color: COLORS.ink,
                    }}
                  >
                    {r.durationMin} min
                  </div>

                  <div
                    style={{
                      fontFamily: FONTS.mono,
                      fontSize: 19,
                      fontWeight: 600,
                      color: r.fareInr !== null ? COLORS.amberSoft : COLORS.inkMuted,
                    }}
                  >
                    {r.fareInr !== null
                      ? `₹${r.fareInr % 1 !== 0 ? r.fareInr.toFixed(1) : Math.round(r.fareInr)}`
                      : "Unavailable"}
                    <span
                      style={{
                        display: "block",
                        fontSize: 10,
                        fontWeight: 400,
                        color: COLORS.inkMuted,
                        textTransform: "uppercase",
                      }}
                    >
                      {r.fareInr !== null
                        ? r.fareState === "USER-INPUT"
                          ? "Fuel only · est."
                          : r.fareState
                        : "Never ₹0"}
                    </span>
                  </div>

                  <div
                    style={{
                      fontFamily: FONTS.mono,
                      fontSize: 19,
                      fontWeight: 600,
                      color: r.co2Kg !== null ? COLORS.emeraldSoft : COLORS.inkMuted,
                    }}
                  >
                    {r.co2Kg !== null ? `${r.co2Kg.toFixed(2)} kg` : "n/a"}
                    <span
                      style={{
                        display: "block",
                        fontSize: 10,
                        fontWeight: 400,
                        color: COLORS.inkMuted,
                      }}
                    >
                      WTW est.
                    </span>
                  </div>

                  <div
                    style={{
                      fontFamily: FONTS.mono,
                      fontSize: 18,
                      color: COLORS.inkSecondary,
                    }}
                  >
                    {r.transfers}
                  </div>

                  <div
                    style={{
                      fontFamily: FONTS.mono,
                      fontSize: 17,
                      color: COLORS.inkSecondary,
                    }}
                  >
                    {r.walkMin > 0 ? `${r.walkMin} min` : "—"}
                    {r.walkM > 0 && (
                      <span
                        style={{
                          display: "block",
                          fontSize: 10,
                          color: COLORS.inkMuted,
                        }}
                      >
                        {r.walkM} m
                      </span>
                    )}
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    {isWinner ? (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 7,
                          padding: "7px 14px",
                          borderRadius: 999,
                          background: COLORS.emerald,
                          color: "#09090B",
                          fontFamily: FONTS.mono,
                          fontSize: 12,
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.06em",
                        }}
                      >
                        <CheckCircle2 size={14} /> {activePreset.label} Pick
                      </span>
                    ) : (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "6px 12px",
                          borderRadius: 999,
                          border: `1px solid ${COLORS.hairline}`,
                          fontFamily: FONTS.mono,
                          fontSize: 11,
                          color: COLORS.inkMuted,
                          textTransform: "uppercase",
                        }}
                      >
                        <Sparkles size={12} /> Alternative
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </AbsoluteFill>
      </Sequence>

      {/* Part B: Real Recording of Priority Toggle & Detail Drawer in /plan */}
      <Sequence from={matrixFrames} durationInFrames={clipFrames}>
        <AbsoluteFill
          style={{
            alignItems: "center",
            justifyContent: "center",
            paddingTop: 48,
            paddingBottom: 68,
          }}
        >
          <BrowserFrame
            videoFile="05-priorities.mp4"
            urlLabel="routewise.app / plan · Priority Ranking & Route Detail"
            badgeText="Live Scoring"
            badgeTone="live"
            zoomFrom={1.0}
            zoomTo={1.04}
            origin="0% 35%"
            durationFrames={clipFrames}
            frameWidth={1456}
            frameHeight={863}
          />
        </AbsoluteFill>
      </Sequence>
    </AbsoluteFill>
  );
};
