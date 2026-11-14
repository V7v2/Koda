import React from "react";
import { interpolate, useCurrentFrame, Easing } from "remotion";
import { TechnicalGrid } from "../components/TechnicalGrid";
import { InterfacePanel } from "../components/InterfacePanel";
import { KineticTypography } from "../components/KineticTypography";
import { BRAND } from "../config/brand";

export const Scene02_Fragmentation: React.FC = () => {
  const frame = useCurrentFrame();

  // Entrance & drift of fragmented UI panels
  const panelProgress = interpolate(frame, [0, 40], [0, 1], {
    easing: Easing.bezier(0.16, 1.0, 0.3, 1.0),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Fragmentation misalignment starts subtle then escalates around F80
  const jitterIntensity = interpolate(frame, [40, 140, 160], [0, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Mechanical freeze stop at F160
  const freezeProgress = interpolate(frame, [150, 165], [1, 0], {
    easing: Easing.bezier(0.22, 1.0, 0.36, 1.0),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div className="relative w-full h-full bg-[#0A0A0C] overflow-hidden select-none flex items-center justify-center">
      <TechnicalGrid opacity={0.2} fadeInDuration={20} specCode="CHAOS // THE FRAGMENTATION" />

      {/* 3D Perspective Stage for Misaligned Interface Panels */}
      <div
        className="absolute inset-0 flex items-center justify-center pointer-events-none"
        style={{ perspective: 1200 }}
      >
        {/* Panel 1: Unanchored Prompt (Left Top) */}
        <InterfacePanel
          title="PROMPT_CONTEXT.TS"
          type="prompt"
          width={400}
          height={210}
          translateX={-420 + jitterIntensity * 25}
          translateY={-170 + jitterIntensity * -18}
          rotateX={6 + jitterIntensity * 5}
          rotateY={12 + jitterIntensity * -6}
          rotateZ={-3 + jitterIntensity * -4}
          opacity={panelProgress * 0.85}
        />

        {/* Panel 2: Token Burn & Unmetered Quota (Right Top) */}
        <InterfacePanel
          title="TOKEN_GATEWAY.API"
          type="tokens"
          width={380}
          height={200}
          translateX={440 + jitterIntensity * -20}
          translateY={-190 + jitterIntensity * 22}
          rotateX={8 + jitterIntensity * -4}
          rotateY={-14 + jitterIntensity * 6}
          rotateZ={4 + jitterIntensity * 3}
          opacity={panelProgress * 0.85}
        />

        {/* Panel 3: Provider Auth Failure (Left Bottom) */}
        <InterfacePanel
          title="CLOUD_PROVIDER_KEY"
          type="apikey"
          width={410}
          height={200}
          translateX={-450 + jitterIntensity * -18}
          translateY={210 + jitterIntensity * 15}
          rotateX={-6 + jitterIntensity * -3}
          rotateY={14 + jitterIntensity * 5}
          rotateZ={2 + jitterIntensity * -2}
          opacity={panelProgress * 0.85}
        />

        {/* Panel 4: Ungoverned Automation Conflict (Right Bottom) */}
        <InterfacePanel
          title="DISPATCH_EXECUTOR"
          type="error"
          width={420}
          height={210}
          translateX={430 + jitterIntensity * 30}
          translateY={200 + jitterIntensity * -14}
          rotateX={-8 + jitterIntensity * 6}
          rotateY={-10 + jitterIntensity * -4}
          rotateZ={-4 + jitterIntensity * 5}
          opacity={panelProgress * 0.85}
        />
      </div>

      {/* Central Sequence of Provocations */}
      <div className="relative z-20 flex flex-col items-center">
        {/* F20 -> F75: "MORE TOOLS." */}
        {frame >= 15 && frame < 75 && (
          <KineticTypography
            text="MORE TOOLS."
            startFrame={15}
            duration={25}
            fontSize={92}
            fontWeight={900}
            color={BRAND.colors.titaniumPrimary}
            initialTracking={-0.03}
            finalTracking={0.03}
            direction="up"
          />
        )}

        {/* F70 -> F125: "MORE COMPLEXITY." */}
        {frame >= 70 && frame < 125 && (
          <KineticTypography
            text="MORE COMPLEXITY."
            startFrame={70}
            duration={25}
            fontSize={92}
            fontWeight={900}
            color={BRAND.colors.titaniumSecondary}
            initialTracking={-0.03}
            finalTracking={0.03}
            direction="up"
          />
        )}

        {/* F120 -> F175: "LESS CONTROL." */}
        {frame >= 120 && (
          <div className="flex flex-col items-center">
            <KineticTypography
              text="LESS CONTROL."
              startFrame={120}
              duration={25}
              fontSize={104}
              fontWeight={900}
              color={BRAND.colors.textWhite}
              showAmberAccent={true}
              initialTracking={-0.04}
              finalTracking={0.04}
              direction="up"
              subtitle="THE EXECUTION PROBLEM REMAINS UNSOLVED"
              subtitleStartOffset={15}
            />
          </div>
        )}
      </div>

      {/* Precise Mechanical Stop & Blackout Wipe at Scene End */}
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
