import React from "react";
import { interpolate, useCurrentFrame, Easing } from "remotion";
import { TechnicalGrid } from "../components/TechnicalGrid";
import { TitaniumPrism } from "../components/TitaniumPrism";
import { BRAND } from "../config/brand";

export const Scene06_FinalBrandFrame: React.FC = () => {
  const frame = useCurrentFrame();

  // Slow, stately forward drift (camera push 1.00 -> 1.03 over 150 frames)
  const cameraScale = interpolate(frame, [0, 150], [1.0, 1.03], {
    easing: Easing.linear,
  });

  // Entrance opacity
  const containerOpacity = interpolate(frame, [0, 25], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Typography tracking expansion
  const wordmarkTracking = interpolate(frame, [30, 80], [-0.03, 0.08], {
    easing: Easing.bezier(0.25, 1.0, 0.5, 1.0),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const wordmarkOpacity = interpolate(frame, [30, 50], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const urlOpacity = interpolate(frame, [60, 80], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div className="relative w-full h-full bg-[#0A0A0C] overflow-hidden select-none flex flex-col items-center justify-center">
      <TechnicalGrid opacity={0.2} fadeInDuration={25} specCode="FINALE // THE SOVEREIGN GATEWAY" />

      {/* Main Stately Frame with Camera Drift */}
      <div
        className="relative z-10 flex flex-col items-center"
        style={{
          transform: `scale(${cameraScale})`,
          opacity: containerOpacity,
        }}
      >
        {/* Monolith Prism */}
        <div className="mb-7">
          <TitaniumPrism
            size={240}
            animateAssembly={true}
            assemblyStartFrame={5}
            assemblyDuration={40}
            showLaserGlint={true}
            glintStartFrame={35}
            showDimensions={false}
          />
        </div>

        {/* Wordmark */}
        <div
          className="flex items-center uppercase leading-none select-none text-[84px] font-black text-white"
          style={{
            fontFamily: BRAND.fonts.display,
            letterSpacing: `${wordmarkTracking}em`,
            opacity: wordmarkOpacity,
            textShadow: "0 10px 40px rgba(0, 0, 0, 0.9)",
          }}
        >
          <span>KODA</span>
          <span
            className="inline-block ml-3 w-[12px] h-[12px] bg-[#FF5500]"
            style={{ boxShadow: "0 0 16px #FF5500" }}
          />
        </div>

        {/* Tagline: ONE INTELLIGENT WORKSPACE. */}
        <div
          className="mt-4 text-[15px] font-semibold uppercase text-[#A0A0A8] font-mono tracking-[0.35em]"
          style={{
            fontFamily: BRAND.fonts.mono,
            opacity: interpolate(frame, [45, 65], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
          }}
        >
          ONE INTELLIGENT WORKSPACE.
        </div>

        {/* URL: KODADEV.IN */}
        <div
          className="mt-6 px-6 py-2.5 rounded-full border border-white/15 bg-white/[0.03] flex items-center gap-3"
          style={{
            opacity: urlOpacity,
          }}
        >
          <span className="w-2 h-2 rounded-full bg-[#FF5500] animate-pulse" />
          <span
            className="text-[17px] font-bold text-white font-mono tracking-[0.25em]"
            style={{ fontFamily: BRAND.fonts.mono }}
          >
            KODADEV.IN
          </span>
        </div>
      </div>
    </div>
  );
};
