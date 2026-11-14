import React from "react";
import { Composition } from "remotion";
import { KodaLaunchReel } from "./KodaLaunchReel";
import { Campaign007MotionTest } from "./campaign007/compositions/Campaign007MotionTest";
import { Campaign007Master } from "./campaign007/compositions/Campaign007Master";
import "./styles.css";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* Campaign 007: 6-Second Motion Test (1920x1080 @ 30fps) */}
      <Composition
        id="Campaign007MotionTest"
        component={Campaign007MotionTest}
        durationInFrames={180}
        fps={30}
        width={1920}
        height={1080}
      />

      {/* Campaign 007: 40-Second Master Brand Film (1920x1080 @ 30fps) */}
      <Composition
        id="Campaign007Master"
        component={Campaign007Master}
        durationInFrames={1200}
        fps={30}
        width={1920}
        height={1080}
      />

      {/* Preserved Previous Campaign: KodaLaunchReel (1080x1920 vertical) */}
      <Composition
        id="KodaLaunchReel"
        component={KodaLaunchReel}
        durationInFrames={900}
        fps={30}
        width={1080}
        height={1920}
      />
    </>
  );
};
