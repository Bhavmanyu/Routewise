import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Car, Clock, Coins, Leaf } from "lucide-react";
import { BackdropGrid, ChapterBadge } from "../components/SceneChrome";
import { COLORS, FONTS } from "../lib/theme";

const CAR_LANES = [
  { y: 120, count: 9, speed: 0.48, dir: 1 },
  { y: 205, count: 10, speed: 0.32, dir: 1 },
  { y: 290, count: 8, speed: 0.60, dir: 1 },
  { y: 375, count: 11, speed: 0.25, dir: -1 },
  { y: 460, count: 9, speed: 0.42, dir: -1 },
  { y: 545, count: 8, speed: 0.55, dir: -1 },
];

export const Scene2Problem: React.FC<{ durationFrames: number }> = ({ durationFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = interpolate(frame, [0, 18], [0, 1], { extrapolateRight: "clamp" });
  const exit = interpolate(frame, [durationFrames - 18, durationFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const cards = [
    {
      icon: Clock,
      label: "Travel time",
      status: "SHOWN",
      statusColor: COLORS.blueBright,
      statusBg: "rgba(79,142,247,0.16)",
      desc: "Most apps show only driving ETA — rarely side-by-side with transit.",
      delay: 30,
    },
    {
      icon: Coins,
      label: "Complete cost",
      status: "HIDDEN",
      statusColor: COLORS.amberSoft,
      statusBg: "rgba(229,169,60,0.16)",
      desc: "Fuel spend, mileage & occupancy are almost never compared to fares.",
      delay: 75,
    },
    {
      icon: Leaf,
      label: "Carbon impact",
      status: "MISSING",
      statusColor: COLORS.redSoft,
      statusBg: "rgba(248,113,113,0.15)",
      desc: "Commuters lack a single well-to-wheel CO₂e baseline across modes.",
      delay: 120,
    },
  ];

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 22% 52%, rgba(229,169,60,0.09) 0%, ${COLORS.bg} 46%, #060709 100%)`,
        opacity: enter * exit,
      }}
    >
      <BackdropGrid opacity={0.45} />
      <ChapterBadge index="01" label="The Blind Spot" accent="amber" />

      <AbsoluteFill
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "110px 88px 120px 88px",
          gap: 72,
        }}
      >
        {/* Left: Stylized Congestion Highway */}
        <div
          style={{
            flex: 1.05,
            height: 670,
            borderRadius: 32,
            position: "relative",
            overflow: "hidden",
            background: "rgba(12, 13, 18, 0.90)",
            border: `1px solid ${COLORS.hairline}`,
            boxShadow: "0 40px 90px rgba(0,0,0,0.65)",
          }}
        >
          {/* Subtle highway header */}
          <div
            style={{
              position: "absolute",
              top: 24,
              left: 28,
              right: 28,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              zIndex: 5,
            }}
          >
            <span
              style={{
                fontFamily: FONTS.mono,
                fontSize: 12,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: COLORS.inkSecondary,
              }}
            >
              Typical urban corridor · Peak hour
            </span>
            <span
              style={{
                fontFamily: FONTS.mono,
                fontSize: 12,
                color: COLORS.amberSoft,
                background: "rgba(229,169,60,0.14)",
                padding: "4px 12px",
                borderRadius: 999,
                border: "1px solid rgba(229,169,60,0.3)",
              }}
            >
              ~1.5 avg. occupancy
            </span>
          </div>

          {/* Lane dividers */}
          <svg
            viewBox="0 0 820 670"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
          >
            {/* Median */}
            <line x1="0" y1="333" x2="820" y2="333" stroke="rgba(229,169,60,0.28)" strokeWidth="2" />
            {CAR_LANES.map((lane, li) => (
              <line
                key={li}
                x1="0"
                y1={lane.y + 42}
                x2="820"
                y2={lane.y + 42}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="1.5"
                strokeDasharray="16 20"
              />
            ))}

            {/* Animated solo-occupancy cars */}
            {CAR_LANES.map((lane, li) =>
              Array.from({ length: lane.count }).map((_, ci) => {
                const spacing = 940 / lane.count;
                const offset = (frame * lane.speed * lane.dir + ci * spacing + li * 43) % 960;
                const x = (offset < 0 ? offset + 960 : offset) - 70;
                const isRed = (ci + li) % 4 === 0;
                return (
                  <g key={`${li}-${ci}`} transform={`translate(${x}, ${lane.y - 12})`}>
                    {/* Tail/headlight glow */}
                    <ellipse
                      cx={lane.dir > 0 ? 52 : 0}
                      cy={12}
                      rx={18}
                      ry={7}
                      fill={isRed ? "rgba(248,113,113,0.22)" : "rgba(252,211,77,0.20)"}
                    />
                    {/* Car body */}
                    <rect
                      x="0"
                      y="0"
                      width="52"
                      height="24"
                      rx="7"
                      fill={isRed ? "#2E1C1E" : "#27231A"}
                      stroke={isRed ? "rgba(248,113,113,0.58)" : "rgba(229,169,60,0.55)"}
                      strokeWidth="1.5"
                    />
                    {/* Cabin windshield */}
                    <rect
                      x={lane.dir > 0 ? 22 : 12}
                      y="4"
                      width="18"
                      height="16"
                      rx="3"
                      fill="rgba(255,255,255,0.10)"
                    />
                    {/* Solo occupant dot */}
                    <circle
                      cx={lane.dir > 0 ? 31 : 21}
                      cy="12"
                      r="3"
                      fill={COLORS.amberSoft}
                    />
                  </g>
                );
              })
            )}
          </svg>

          {/* Bottom congestion callout */}
          <div
            style={{
              position: "absolute",
              left: 28,
              right: 28,
              bottom: 24,
              padding: "16px 20px",
              borderRadius: 18,
              background: "rgba(9, 10, 14, 0.86)",
              border: `1px solid ${COLORS.hairline}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <Car size={22} color={COLORS.amberSoft} />
              <span style={{ fontFamily: FONTS.sans, fontSize: 16, color: COLORS.ink }}>
                Individual car trips dominate road space
              </span>
            </div>
            <span
              style={{
                fontFamily: FONTS.mono,
                fontSize: 12,
                color: COLORS.inkMuted,
                textTransform: "uppercase",
              }}
            >
              Illustrative view
            </span>
          </div>
        </div>

        {/* Right: Problem Statement + Cost Blind-Spot Cards */}
        <div style={{ flex: 0.95, display: "flex", flexDirection: "column", gap: 26 }}>
          <div>
            <h2
              style={{
                margin: 0,
                fontFamily: FONTS.sans,
                fontSize: 54,
                fontWeight: 600,
                letterSpacing: "-0.036em",
                lineHeight: 1.07,
                color: COLORS.ink,
              }}
            >
              We choose routes without seeing the{" "}
              <span
                style={{
                  fontFamily: FONTS.serifItalic,
                  fontStyle: "italic",
                  fontWeight: 400,
                  fontSize: 66,
                  color: COLORS.amberSoft,
                }}
              >
                full cost.
              </span>
            </h2>
            <p
              style={{
                marginTop: 18,
                fontFamily: FONTS.sans,
                fontSize: 21,
                lineHeight: 1.48,
                color: COLORS.inkSecondary,
              }}
            >
              Every daily commute trades time, money, and carbon — yet most
              planners hide two of the three.
            </p>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 8 }}>
            {cards.map((c) => {
              const Icon = c.icon;
              const s = spring({
                frame: frame - c.delay,
                fps,
                config: { damping: 18, stiffness: 130 },
              });
              const op = interpolate(frame, [c.delay, c.delay + 18], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              });
              return (
                <div
                  key={c.label}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 20,
                    padding: "20px 24px",
                    borderRadius: 22,
                    background: "rgba(17, 19, 26, 0.88)",
                    border: `1px solid ${COLORS.hairline}`,
                    opacity: op,
                    transform: `translateX(${(1 - s) * 28}px)`,
                  }}
                >
                  <div
                    style={{
                      width: 50,
                      height: 50,
                      borderRadius: 15,
                      background: "rgba(255,255,255,0.05)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Icon size={24} color={c.statusColor} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        marginBottom: 4,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: FONTS.sans,
                          fontSize: 21,
                          fontWeight: 600,
                          color: COLORS.ink,
                        }}
                      >
                        {c.label}
                      </span>
                      <span
                        style={{
                          fontFamily: FONTS.mono,
                          fontSize: 12,
                          fontWeight: 600,
                          letterSpacing: "0.1em",
                          padding: "4px 11px",
                          borderRadius: 999,
                          background: c.statusBg,
                          color: c.statusColor,
                        }}
                      >
                        {c.status}
                      </span>
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontFamily: FONTS.sans,
                        fontSize: 15,
                        lineHeight: 1.4,
                        color: COLORS.inkSecondary,
                      }}
                    >
                      {c.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
