import React from "react";
import { Sequence, Audio, staticFile, interpolate, useCurrentFrame } from "remotion";
import { Scene01_Interruption } from "../scenes/Scene01_Interruption";
import { Scene03_KodaReveal } from "../scenes/Scene03_KodaReveal";
import { ProductShowcase } from "../components/ProductShowcase";
import { TechnicalGrid } from "../components/TechnicalGrid";

/**
 * 6-Second Motion Test (180 frames @ 30 FPS, 1920x1080)
 * Evaluates Typography Quality, Prism Geometry, Transition Engineering & Brand Identity.
 *
 * Sequence:
 * - 0..70   (0.0s - 2.3s): Scene 01 Interruption (Awakening & Kinetic Typography)
 * - 70..130 (2.3s - 4.3s): Scene 03 Koda Monolith Prism Reveal (Assembly & Chamfer Glint)
 * - 130..180 (4.3s - 6.0s): Scene 04 Authentic Product Interface & Finale
 */
export const Campaign007MotionTest: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <div className="relative w-[1920px] h-[1080px] bg-[#0A0A0C] text-white overflow-hidden select-none">
      {/* Synchronized Ambient Bed Audio */}
      <Audio
        src={staticFile("assets/campaign007/audio/ambient_bed.wav")}
        volume={(f) =>
          interpolate(f, [0, 20, 150, 180], [0, 0.85, 0.85, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          })
        }
      />

      {/* Shot A: The Interruption Typography */}
      <Sequence from={0} durationInFrames={75} name="Test_Shot_01_Interruption">
        <Scene01_Interruption />
      </Sequence>

      {/* Shot B: Monolith Prism Geometric Assembly */}
      <Sequence from={70} durationInFrames={65} name="Test_Shot_02_PrismAssembly">
        <Scene03_KodaReveal />
      </Sequence>

      {/* Shot C: Authentic Product Interface Demonstration */}
      <Sequence from={130} durationInFrames={50} name="Test_Shot_03_ProductShowcase">
        <div className="relative w-full h-full bg-[#0A0A0C]">
          <TechnicalGrid opacity={0.18} specCode="VERIFICATION // AUTHENTIC WORKSPACE" />
          <ProductShowcase
            screenshotName="1440_workspace_chat.png"
            badgeText="VERIFIED LOCAL RUNTIME"
            featureTitle="INTELLIGENT WORKSPACE"
            featureSubtitle="Persistent memory, multi-provider model fleet, and governed execution."
            cameraTiltX={1.5}
            cameraTiltY={-1.5}
            scaleStart={0.96}
            scaleEnd={1.02}
            highlightCoordinates={{
              x: 28,
              y: 91,
              width: 44,
              height: 6.5,
              label: "MANAGED DISPATCH PIPELINE",
            }}
            enterFrame={0}
            duration={50}
          />
        </div>
      </Sequence>
    </div>
  );
};
