import React from "react";
import { interpolate, useCurrentFrame, Easing } from "remotion";
import { TechnicalGrid } from "../components/TechnicalGrid";
import { KineticTypography } from "../components/KineticTypography";
import { BRAND } from "../config/brand";

export const Scene05_Philosophy: React.FC = () => {
  const frame = useCurrentFrame();

  // Central Orange Accent Line that shifts its geometry for each pillar
  const laserX = interpolate(frame, [0, 70, 140, 210], [0, 120, -120, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const laserWidth = interpolate(frame, [10, 40], [0, 960], {
    easing: Easing.bezier(0.16, 1.0, 0.3, 1.0),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div className="relative w-full h-full bg-[#0A0A0C] overflow-hidden select-none flex flex-col items-center justify-center">
      <TechnicalGrid opacity={0.22} fadeInDuration={20} specCode="CORE PHILOSOPHY // 3 PILLARS" />

      {/* Dynamic Laser Line */}
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        style={{
          width: `${laserWidth}px`,
          height: "1px",
          background: `linear-gradient(90deg, transparent 0%, rgba(255, 85, 0, 0.15) 20%, #FF5500 50%, rgba(255, 85, 0, 0.15) 80%, transparent 100%)`,
          boxShadow: "0 0 16px rgba(255, 85, 0, 0.6)",
          transform: `translate(-50%, -50%) translate(${laserX}px, -110px)`,
        }}
      />

      {/* Core Typographic Pillars in Cadence */}
      <div className="relative z-10 flex flex-col items-center">
        {/* Pillar 1: INTELLIGENCE (Frames 0 - 75) */}
        {frame >= 10 && frame < 75 && (
          <KineticTypography
            text="INTELLIGENCE."
            startFrame={10}
            duration={25}
            fontSize={110}
            fontWeight={900}
            color={BRAND.colors.textWhite}
            showAmberAccent={false}
            initialTracking={-0.04}
            finalTracking={0.03}
            direction="up"
            subtitle="MODEL DIVERSITY WITHOUT VENDOR LOCK-IN"
            subtitleStartOffset={15}
          />
        )}

        {/* Pillar 2: EXECUTION (Frames 70 - 145) */}
        {frame >= 70 && frame < 145 && (
          <KineticTypography
            text="EXECUTION."
            startFrame={70}
            duration={25}
            fontSize={110}
            fontWeight={900}
            color={BRAND.colors.titaniumPrimary}
            showAmberAccent={false}
            initialTracking={-0.04}
            finalTracking={0.03}
            direction="right"
            subtitle="AUTONOMOUS ACTIONS WITH RELIABLE PERSISTENCE"
            subtitleStartOffset={15}
          />
        )}

        {/* Pillar 3: CONTROL (Frames 140 - 210) */}
        {frame >= 140 && (
          <div className="flex flex-col items-center">
            <KineticTypography
              text="CONTROL."
              startFrame={140}
              duration={25}
              fontSize={110}
              fontWeight={900}
              color={BRAND.colors.textWhite}
              showAmberAccent={true}
              initialTracking={-0.04}
              finalTracking={0.04}
              direction="horizontal-split"
              subtitle="EXPLICIT HUMAN APPROVAL & AUDIT EVIDENCE"
              subtitleStartOffset={15}
            />

            {/* Central Philosophical Thesis */}
            <div
              className="mt-8 px-6 py-2 rounded-full border border-white/10 bg-white/[0.02] text-[13px] uppercase font-mono tracking-[0.25em] text-[#EDEDF0]"
              style={{
                fontFamily: BRAND.fonts.mono,
                opacity: interpolate(frame, [165, 185], [0, 1], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                }),
              }}
            >
              "AI IS NOT THE PRODUCT. WHAT YOU CAN DO WITH IT IS."
            </div>
          </div>
        )}
      </div>

      {/* Frame Scene Out Transition */}
      <div
        className="absolute inset-0 bg-[#0A0A0C] pointer-events-none"
        style={{
          opacity: interpolate(frame, [198, 210], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      />
    </div>
  );
};
