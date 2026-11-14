import React from "react";
import { Sequence, Audio, staticFile, interpolate } from "remotion";
import { Scene01_Interruption } from "../scenes/Scene01_Interruption";
import { Scene02_Fragmentation } from "../scenes/Scene02_Fragmentation";
import { Scene03_KodaReveal } from "../scenes/Scene03_KodaReveal";
import { Scene04_Product } from "../scenes/Scene04_Product";
import { Scene05_Philosophy } from "../scenes/Scene05_Philosophy";
import { Scene06_FinalBrandFrame } from "../scenes/Scene06_FinalBrandFrame";
import { TIMELINE } from "../config/timeline";

/**
 * 40-Second Master Brand Film for Koda Dev (1200 frames @ 30 FPS, 1920x1080)
 * Campaign 007: "The Intelligence Behind the Interface"
 *
 * Storyboard Breakdown:
 * - 00:00–00:05 (F0–F150):   SCENE 01 — THE INTERRUPTION
 * - 00:05–00:11 (F150–F330): SCENE 02 — THE FRAGMENTATION
 * - 00:11–00:17 (F330–F510): SCENE 03 — THE KODA REVEAL
 * - 00:17–00:28 (F510–F840): SCENE 04 — THE PRODUCT (Authentic 1440p UI)
 * - 00:28–00:35 (F840–F1050): SCENE 05 — THE PHILOSOPHY (3 Pillars)
 * - 00:35–00:40 (F1050–F1200): SCENE 06 — THE FINAL BRAND FRAME
 */
export const Campaign007Master: React.FC = () => {
  return (
    <div className="relative w-[1920px] h-[1080px] bg-[#0A0A0C] text-white overflow-hidden select-none">
      {/* Synchronized Ambient Bed Soundscape */}
      <Audio
        src={staticFile("assets/campaign007/audio/ambient_bed.wav")}
        volume={(f) =>
          interpolate(f, [0, 45, 1140, 1200], [0, 0.85, 0.85, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          })
        }
      />

      {/* SCENE 01: THE INTERRUPTION (F0 - F150) */}
      <Sequence
        from={TIMELINE.scenes.scene01.from}
        durationInFrames={TIMELINE.scenes.scene01.duration}
        name="01-The-Interruption"
      >
        <Scene01_Interruption />
      </Sequence>

      {/* SCENE 02: THE FRAGMENTATION (F150 - F330) */}
      <Sequence
        from={TIMELINE.scenes.scene02.from}
        durationInFrames={TIMELINE.scenes.scene02.duration}
        name="02-The-Fragmentation"
      >
        <Scene02_Fragmentation />
      </Sequence>

      {/* SCENE 03: THE KODA REVEAL (F330 - F510) */}
      <Sequence
        from={TIMELINE.scenes.scene03.from}
        durationInFrames={TIMELINE.scenes.scene03.duration}
        name="03-The-Koda-Reveal"
      >
        <Scene03_KodaReveal />
      </Sequence>

      {/* SCENE 04: THE PRODUCT (F510 - F840) */}
      <Sequence
        from={TIMELINE.scenes.scene04.from}
        durationInFrames={TIMELINE.scenes.scene04.duration}
        name="04-The-Product"
      >
        <Scene04_Product />
      </Sequence>

      {/* SCENE 05: THE PHILOSOPHY (F840 - F1050) */}
      <Sequence
        from={TIMELINE.scenes.scene05.from}
        durationInFrames={TIMELINE.scenes.scene05.duration}
        name="05-The-Philosophy"
      >
        <Scene05_Philosophy />
      </Sequence>

      {/* SCENE 06: THE FINAL BRAND FRAME (F1050 - F1200) */}
      <Sequence
        from={TIMELINE.scenes.scene06.from}
        durationInFrames={TIMELINE.scenes.scene06.duration}
        name="06-The-Final-Brand-Frame"
      >
        <Scene06_FinalBrandFrame />
      </Sequence>
    </div>
  );
};
