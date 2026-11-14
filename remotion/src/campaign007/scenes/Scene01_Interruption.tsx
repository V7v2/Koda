import React from "react";
import { interpolate, useCurrentFrame, Easing } from "remotion";
import { TechnicalGrid } from "../components/TechnicalGrid";
import { KineticTypography } from "../components/KineticTypography";
import { BRAND } from "../config/brand";

export const Scene01_Interruption: React.FC = () => {
  const frame = useCurrentFrame();

  // Safety Amber horizontal datum line animation (F15 -> F45)
  const laserWidth = interpolate(frame, [15, 45], [0, 800], {
    easing: Easing.bezier(0.16, 1.0, 0.3, 1.0),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const laserOpacity = interpolate(frame, [15, 25, 120, 145], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div className="relative w-full h-full bg-[#0A0A0C] overflow-hidden select-none flex flex-col items-center justify-center">
      {/* Background Architectural Grid */}
      <TechnicalGrid opacity={0.25} fadeInDuration={35} specCode="PROMPT 001 // THE INTERRUPTION" />

      {/* Safety Amber Horizontal Alignment Datum Line */}
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        style={{
          width: `${laserWidth}px`,
          height: "1px",
          background: `linear-gradient(90deg, transparent 0%, rgba(255, 85, 0, 0.2) 20%, #FF5500 50%, rgba(255, 85, 0, 0.2) 80%, transparent 100%)`,
          boxShadow: "0 0 16px rgba(255, 85, 0, 0.7)",
          opacity: laserOpacity,
          transform: "translate(-50%, -50%) translateY(-110px)",
        }}
      />

      {/* Centered Typography Sequences */}
      <div className="relative z-10 flex flex-col items-center">
        {/* Line 1: THE WORLD DOESN'T NEED (F25 -> F135) */}
        {frame >= 25 && frame < 145 && (
          <KineticTypography
            text="THE WORLD DOESN'T NEED"
            startFrame={25}
            duration={35}
            fontSize={68}
            fontWeight={800}
            color={BRAND.colors.titaniumPrimary}
            initialTracking={-0.03}
            finalTracking={0.02}
            direction="up"
            align="center"
          />
        )}

        {/* Line 2: ANOTHER CHATBOT. (F75 -> F145) */}
        {frame >= 75 && frame < 148 && (
          <div className="mt-6">
            <KineticTypography
              text="ANOTHER CHATBOT."
              startFrame={75}
              duration={30}
              fontSize={108}
              fontWeight={900}
              color={BRAND.colors.textWhite}
              showAmberAccent={false}
              initialTracking={-0.04}
              finalTracking={0.01}
              direction="up"
              align="center"
              subtitle="UNGOVERNED CHAT IS NOT AN INFRASTRUCTURE"
              subtitleStartOffset={20}
            />
          </div>
        )}
      </div>

      {/* Frame Scene Out Transition */}
      <div
        className="absolute inset-0 bg-[#0A0A0C] pointer-events-none"
        style={{
          opacity: interpolate(frame, [138, 150], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      />
    </div>
  );
};
