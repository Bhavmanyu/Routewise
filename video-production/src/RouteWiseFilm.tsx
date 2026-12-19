import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile } from "remotion";
import { Subtitles } from "./components/Subtitles";
import { COLORS, FPS } from "./lib/theme";
import { Scene1Hook } from "./scenes/Scene1Hook";
import { Scene2Problem } from "./scenes/Scene2Problem";
import { Scene3Product } from "./scenes/Scene3Product";
import { Scene4Impact } from "./scenes/Scene4Impact";
import { Scene5Intelligence } from "./scenes/Scene5Intelligence";
import { Scene6Closing } from "./scenes/Scene6Closing";
import type { DemoData, TimingsData } from "./types/demo";

import demoDataJson from "./data/demo-data.json";
import timingsJson from "./data/timings.json";

const demoData = demoDataJson as DemoData;
const timings = timingsJson as TimingsData;

export const RouteWiseFilm: React.FC = () => {
  const s1f = Math.round(timings.sceneStarts.s1 * FPS);
  const s2f = Math.round(timings.sceneStarts.s2 * FPS);
  const s3f = Math.round(timings.sceneStarts.s3 * FPS);
  const s4f = Math.round(timings.sceneStarts.s4 * FPS);
  const s5f = Math.round(timings.sceneStarts.s5 * FPS);
  const s6f = Math.round(timings.sceneStarts.s6 * FPS);
  const endF = timings.totalFrames;

  return (
    <AbsoluteFill style={{ background: COLORS.bgDeep }}>
      {/* Mastered mixed audio: narration + ducked ambient electronic bed + subtle SFX */}
      <Audio src={staticFile("audio/master-mix.wav")} volume={1} />

      <Sequence from={s1f} durationInFrames={s2f - s1f}>
        <Scene1Hook durationFrames={s2f - s1f} />
      </Sequence>

      <Sequence from={s2f} durationInFrames={s3f - s2f}>
        <Scene2Problem durationFrames={s3f - s2f} />
      </Sequence>

      <Sequence from={s3f} durationInFrames={s4f - s3f}>
        <Scene3Product durationFrames={s4f - s3f} data={demoData} />
      </Sequence>

      <Sequence from={s4f} durationInFrames={s5f - s4f}>
        <Scene4Impact durationFrames={s5f - s4f} data={demoData} />
      </Sequence>

      <Sequence from={s5f} durationInFrames={s6f - s5f}>
        <Scene5Intelligence durationFrames={s6f - s5f} data={demoData} />
      </Sequence>

      <Sequence from={s6f} durationInFrames={endF - s6f}>
        <Scene6Closing durationFrames={endF - s6f} />
      </Sequence>

      {/* Broadcast-clean synchronized subtitles */}
      <Subtitles cues={timings.subtitles} />
    </AbsoluteFill>
  );
};
