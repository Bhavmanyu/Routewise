import { loadFont as loadPlusJakarta } from "@remotion/google-fonts/PlusJakartaSans";
import { loadFont as loadInstrumentSerif } from "@remotion/google-fonts/InstrumentSerif";
import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";

export const jakartaFont = loadPlusJakarta("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

export const instrumentSerifRegular = loadInstrumentSerif("normal", {
  weights: ["400"],
  subsets: ["latin"],
});

export const instrumentSerifItalic = loadInstrumentSerif("italic", {
  weights: ["400"],
  subsets: ["latin"],
});

export const monoFont = loadJetBrainsMono("normal", {
  weights: ["400", "500", "600"],
  subsets: ["latin"],
});

export const COLORS = {
  bg: "#09090B",
  bgDeep: "#05070B",
  surface: "#111319",
  surfaceGlass: "rgba(13, 15, 22, 0.82)",
  hairline: "rgba(255, 255, 255, 0.09)",
  hairlineStrong: "rgba(255, 255, 255, 0.16)",
  ink: "#F5F5F4",
  inkSecondary: "#A1A1AA",
  inkMuted: "#6B6B76",
  emerald: "#10B981",
  emeraldSoft: "#34D399",
  emeraldGlow: "rgba(16, 185, 129, 0.28)",
  blue: "#4F8EF7",
  blueBright: "#60A5FA",
  blueGoogle: "#4285F4",
  blueGlow: "rgba(79, 142, 247, 0.28)",
  amber: "#E5A93C",
  amberSoft: "#FCD34D",
  amberGlow: "rgba(229, 169, 60, 0.25)",
  redSoft: "#F87171",
} as const;

export const FONTS = {
  sans: jakartaFont.fontFamily,
  serifItalic: instrumentSerifItalic.fontFamily,
  serif: instrumentSerifRegular.fontFamily,
  mono: monoFont.fontFamily,
} as const;

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;
