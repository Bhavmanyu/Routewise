import React from "react";
import { Composition } from "remotion";
import { RouteWiseFilm } from "./RouteWiseFilm";
import { FPS, HEIGHT, WIDTH } from "./lib/theme";
import timingsJson from "./data/timings.json";
import type { TimingsData } from "./types/demo";

const timings = timingsJson as TimingsData;

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="RouteWiseHackathonDemo"
      component={RouteWiseFilm}
      durationInFrames={timings.totalFrames}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
    />
  );
};
