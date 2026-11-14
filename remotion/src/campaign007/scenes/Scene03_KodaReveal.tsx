import React from "react";
import { interpolate, useCurrentFrame, Easing } from "remotion";
import { TechnicalGrid } from "../components/TechnicalGrid";
import { TitaniumPrism } from "../components/TitaniumPrism";
import { KineticTypography } from "../components/KineticTypography";
import { BRAND } from "../config/brand";

export const Scene03_KodaReveal: React.FC = () => {
  const frame = useCurrentFrame();

  // Datum scan laser line (sweeps across horizontally at F30..F70)
  const laserWidth = interpolate(frame, [25, 60], [0, 1100], {
    easing: Easing.bezier(0.16, 1.0, 0.3, 1.0),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const laserOpacity = interpolate(frame, [25, 45, 120, 150], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Wordmark horizontal tracking expansion
  const wordmarkTracking = interpolate(frame, [70, 130], [-0.03, 0.08], {
    easing: Easing.bezier(0.25, 1.0, 0.5, 1.0),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const wordmarkOpacity = interpolate(frame, [70, 95], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div className="relative w-full h-full bg-[#0A0A0C] overflow-hidden select-none flex flex-col items-center justify-center">
      <TechnicalGrid opacity={0.22} fadeInDuration={25} specCode="REVELATION // KODA CONVERGENCE" />

      {/* Safety Amber Horizontal Alignment Datum Line */}
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        style={{
          width: `${laserWidth}px`,
          height: "1.5px",
          background: `linear-gradient(90deg, transparent 0%, rgba(255, 85, 0, 0.2) 25%, #FF5500 50%, rgba(255, 85, 0, 0.2) 75%, transparent 100%)`,
          boxShadow: "0 0 20px rgba(255, 85, 0, 0.75)",
          opacity: laserOpacity,
          transform: "translate(-50%, -50%) translateY(-55px)",
        }}
      />

      {/* Central Hero Composition */}
      <div className="relative z-10 flex flex-col items-center">
        {/* The Titanium Three-Segment Monolith Prism */}
        <div className="mb-8">
          <TitaniumPrism
            size={260}
            animateAssembly={true}
            assemblyStartFrame={15}
            assemblyDuration={50}
            showLaserGlint={true}
            glintStartFrame={55}
            showDimensions={true}
          />
        </div>

        {/* Primary Wordmark & Reveal */}
        <div className="flex flex-col items-center">
          {frame >= 60 && (
            <div
              className="flex items-center uppercase leading-none select-none"
              style={{
                fontFamily: BRAND.fonts.display,
                fontSize: "88px",
                fontWeight: 900,
                color: BRAND.colors.titaniumPrimary,
                letterSpacing: `${wordmarkTracking}em`,
                opacity: wordmarkOpacity,
                textShadow: "0 12px 48px rgba(0, 0, 0, 0.9)",
              }}
            >
              <span>MEET KODA</span>
              <span
                className="inline-block ml-4 w-[14px] h-[14px] bg-[#FF5500]"
                style={{
                  boxShadow: "0 0 20px #FF5500",
                }}
              />
            </div>
          )}

          {/* Subtitle: INTELLIGENCE. EXECUTION. CONTROL. */}
          {frame >= 85 && (
            <div
              className="mt-6 text-[16px] font-semibold uppercase text-[#8E8E93]"
              style={{
                fontFamily: BRAND.fonts.mono,
                letterSpacing: "0.38em",
                opacity: interpolate(frame, [85, 110], [0, 1], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                }),
              }}
            >
              INTELLIGENCE. EXECUTION. CONTROL.
            </div>
          )}
        </div>
      </div>

      {/* Frame Scene Out Transition */}
      <div
        className="absolute inset-0 bg-[#0A0A0C] pointer-events-none"
        style={{
          opacity: interpolate(frame, [168, 180], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      />
    </div>
  );
};
