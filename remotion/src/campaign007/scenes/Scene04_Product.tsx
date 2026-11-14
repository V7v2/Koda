import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { TechnicalGrid } from "../components/TechnicalGrid";
import { ProductShowcase } from "../components/ProductShowcase";

export const Scene04_Product: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <div className="relative w-full h-full bg-[#0A0A0C] overflow-hidden select-none">
      <TechnicalGrid opacity={0.16} fadeInDuration={20} specCode="EXECUTION // GOVERNED PLATFORM" />

      {/* Phase 4A: The Workspace Chat Interface (Frames 0 - 115) */}
      {frame >= 0 && frame < 120 && (
        <ProductShowcase
          screenshotName="1440_workspace_chat.png"
          badgeText="AUTONOMOUS WORKSPACE"
          featureTitle="PERSISTENT CONTEXT & CHAT"
          featureSubtitle="Your AI forgets. Koda keeps the notes with persistent memory threads."
          cameraTiltX={2.2}
          cameraTiltY={-1.8}
          scaleStart={0.93}
          scaleEnd={1.03}
          highlightCoordinates={{
            x: 28,
            y: 91,
            width: 44,
            height: 6.5,
            label: "MANAGED DISPATCH PIPELINE",
          }}
          enterFrame={0}
          duration={115}
        />
      )}

      {/* Phase 4B: Model Routing & Multi-Provider Engine (Frames 105 - 225) */}
      {frame >= 105 && frame < 230 && (
        <ProductShowcase
          screenshotName="1440_account_center_routing.png"
          badgeText="DYNAMIC MODEL ROUTING"
          featureTitle="AUTONOMOUS ROUTING ENGINE"
          featureSubtitle="Intelligent request dispatch across Claude 3.5 Sonnet, GPT-4o, and Gemini 2.0."
          cameraTiltX={1.8}
          cameraTiltY={1.5}
          scaleStart={0.93}
          scaleEnd={1.03}
          highlightCoordinates={{
            x: 52,
            y: 28,
            width: 42,
            height: 18,
            label: "LATENCY & CAPABILITY BALANCING",
          }}
          enterFrame={105}
          duration={120}
        />
      )}

      {/* Phase 4C: Governed Execution & Approval Checkpoints (Frames 215 - 330) */}
      {frame >= 215 && (
        <ProductShowcase
          screenshotName="1440_inspector_approvals.png"
          badgeText="EXECUTION GOVERNANCE"
          featureTitle="HUMAN-IN-THE-LOOP CHECKPOINTS"
          featureSubtitle="Strict verification gates before state mutation, tool invocation, or credit burn."
          cameraTiltX={2.0}
          cameraTiltY={-1.2}
          scaleStart={0.93}
          scaleEnd={1.03}
          highlightCoordinates={{
            x: 24,
            y: 35,
            width: 52,
            height: 25,
            label: "APPROVAL GATE // REQUIRES HUMAN SIGN-OFF",
          }}
          enterFrame={215}
          duration={115}
        />
      )}

      {/* Scene End Out Transition */}
      <div
        className="absolute inset-0 bg-[#0A0A0C] pointer-events-none"
        style={{
          opacity: interpolate(frame, [315, 330], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      />
    </div>
  );
};
