import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { COLORS } from "../lib/theme";

const STREET_PATHS = [
  // Horizontal & gently angled urban avenues
  "M -60 190 L 420 205 L 880 175 L 1380 215 L 1980 180",
  "M -60 355 L 360 340 L 760 390 L 1220 355 L 1640 385 L 1980 345",
  "M -60 540 L 480 515 L 940 555 L 1460 510 L 1980 548",
  "M -60 725 L 410 745 L 890 695 L 1350 740 L 1980 715",
  "M -60 895 L 520 875 L 1060 925 L 1540 890 L 1980 910",
  // Vertical & diagonal cross-streets
  "M 210 -40 L 235 340 L 195 720 L 245 1120",
  "M 470 -40 L 455 290 L 515 620 L 465 1120",
  "M 760 -40 L 785 385 L 740 760 L 795 1120",
  "M 1080 -40 L 1045 310 L 1110 680 L 1055 1120",
  "M 1390 -40 L 1425 360 L 1365 730 L 1410 1120",
  "M 1690 -40 L 1660 330 L 1720 710 L 1680 1120",
  // Subtle secondary diagonals
  "M 100 980 L 580 520 L 1090 290 L 1780 95",
  "M 180 120 L 660 470 L 1240 690 L 1850 960",
];

// Primary signature transit lines (emerald + electric blue + muted amber car artery)
const EMERALD_LINE = "M 140 820 C 420 740, 560 490, 960 450 C 1280 418, 1460 280, 1780 210";
const BLUE_LINE = "M 220 230 C 520 310, 740 580, 1080 610 C 1380 635, 1590 470, 1810 420";
const SUB_BRANCH = "M 760 980 C 860 760, 900 580, 960 450 C 1020 310, 1210 190, 1420 80";
const RIVER_BAND = "M -60 660 C 310 610, 490 790, 860 720 C 1220 650, 1450 840, 1980 760";

const HUBS = [
  { x: 470, y: 550, c: COLORS.emeraldSoft, r: 6 },
  { x: 960, y: 450, c: COLORS.emeraldSoft, r: 9 },
  { x: 1410, y: 295, c: COLORS.emeraldSoft, r: 6 },
  { x: 635, y: 445, c: COLORS.blueBright, r: 6 },
  { x: 1080, y: 610, c: COLORS.blueBright, r: 8 },
  { x: 1545, y: 515, c: COLORS.blueBright, r: 6 },
  { x: 1780, y: 210, c: COLORS.emeraldSoft, r: 7 },
  { x: 220, y: 230, c: COLORS.blueBright, r: 6 },
];

export const AnimatedCityMap: React.FC<{
  dimmed?: number;
  zoomFrom?: number;
  zoomTo?: number;
  totalFrames?: number;
  drawStart?: number;
}> = ({
  dimmed = 1,
  zoomFrom = 1.0,
  zoomTo = 1.07,
  totalFrames = 260,
  drawStart = 0,
}) => {
  const frame = useCurrentFrame();
  const f = Math.max(0, frame - drawStart);

  const scale = interpolate(frame, [0, totalFrames], [zoomFrom, zoomTo], {
    extrapolateRight: "clamp",
  });
  const panX = interpolate(frame, [0, totalFrames], [0, -18], {
    extrapolateRight: "clamp",
  });

  const drawEmerald = interpolate(f, [0, 80], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const drawBlue = interpolate(f, [18, 96], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const drawSub = interpolate(f, [32, 110], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const ease = (t: number) => 1 - Math.pow(1 - t, 3);

  const pulse = (offset: number) => {
    const cycle = ((frame + offset) % 72) / 72;
    return {
      r: 8 + cycle * 32,
      o: (1 - cycle) * 0.45,
    };
  };

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        background: `radial-gradient(circle at 55% 42%, #111926 0%, ${COLORS.bg} 62%, #050608 100%)`,
      }}
    >
      <svg
        width="1920"
        height="1080"
        viewBox="0 0 1920 1080"
        style={{
          transform: `scale(${scale}) translateX(${panX}px)`,
          transformOrigin: "50% 50%",
          opacity: dimmed,
        }}
      >
        <defs>
          <filter id="glow-emerald" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="glow-blue" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="7" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Ambient river channel */}
        <path
          d={RIVER_BAND}
          fill="none"
          stroke="rgba(30, 58, 92, 0.34)"
          strokeWidth="58"
          strokeLinecap="round"
        />

        {/* Minor street blocks */}
        <g opacity="0.24">
          {Array.from({ length: 16 }).map((_, i) => (
            <line
              key={`v-${i}`}
              x1={i * 130 + 30}
              y1={0}
              x2={i * 130 + 30}
              y2={1080}
              stroke="#3b485a"
              strokeWidth="1"
            />
          ))}
          {Array.from({ length: 10 }).map((_, i) => (
            <line
              key={`h-${i}`}
              x1={0}
              y1={i * 118 + 20}
              x2={1920}
              y2={i * 118 + 20}
              stroke="#3b485a"
              strokeWidth="1"
            />
          ))}
        </g>

        {/* Arterial road network */}
        {STREET_PATHS.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="none"
            stroke="rgba(148, 163, 184, 0.14)"
            strokeWidth={i < 5 ? 2.4 : 1.6}
          />
        ))}

        {/* Sub branch line */}
        <path
          d={SUB_BRANCH}
          fill="none"
          stroke={COLORS.emerald}
          strokeOpacity="0.45"
          strokeWidth="2.5"
          strokeDasharray="10 10"
          pathLength={1}
          strokeDashoffset={1 - ease(drawSub)}
        />

        {/* Glowing Electric Blue Transit Line */}
        <path
          d={BLUE_LINE}
          fill="none"
          stroke={COLORS.blue}
          strokeWidth="4.5"
          strokeLinecap="round"
          filter="url(#glow-blue)"
          opacity="0.82"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - ease(drawBlue)}
        />

        {/* Glowing Emerald Primary Corridor */}
        <path
          d={EMERALD_LINE}
          fill="none"
          stroke={COLORS.emeraldSoft}
          strokeWidth="5.5"
          strokeLinecap="round"
          filter="url(#glow-emerald)"
          opacity="0.92"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - ease(drawEmerald)}
        />

        {/* Animated travelling dashes along emerald corridor */}
        <path
          d={EMERALD_LINE}
          fill="none"
          stroke="#ECFEFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="14 110"
          strokeDashoffset={-frame * 5.5}
          opacity={ease(drawEmerald) * 0.72}
        />
        <path
          d={BLUE_LINE}
          fill="none"
          stroke="#DBEAFE"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="12 130"
          strokeDashoffset={-frame * 4.4 + 40}
          opacity={ease(drawBlue) * 0.65}
        />

        {/* Transit hub nodes with subtle radar rings */}
        {HUBS.map((h, idx) => {
          const p = pulse(idx * 17);
          const show = interpolate(f, [15 + idx * 7, 35 + idx * 7], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          return (
            <g key={idx} opacity={show}>
              <circle
                cx={h.x}
                cy={h.y}
                r={p.r}
                fill="none"
                stroke={h.c}
                strokeWidth="1.5"
                opacity={p.o}
              />
              <circle
                cx={h.x}
                cy={h.y}
                r={h.r}
                fill={COLORS.bg}
                stroke={h.c}
                strokeWidth="2.8"
              />
            </g>
          );
        })}
      </svg>

      {/* Architectural radial vignette for razor-sharp typography legibility */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse at center, rgba(9,9,11,0.18) 0%, rgba(9,9,11,0.72) 66%, rgba(5,6,8,0.96) 100%)",
        }}
      />
    </div>
  );
};
