import React from "react";
import { Sequence } from "remotion";
import { KineticTextHook } from "./components/sequences/KineticTextHook";
import { DashboardPreview } from "./components/sequences/DashboardPreview";
import { FinalCTAScreen } from "./components/sequences/FinalCTAScreen";

/**
 * 30-second (900 frames @ 30fps) 9:16 vertical SaaS promo reel for Koda Dev.
 *
 * Timeline:
 * - 0..120   (00:00–00:04): KineticTextHook (Shot 01 — AI chaos & collapse)
 * - 120..690 (00:04–00:23): DashboardPreview (Shots 02–05 — Workspace, Routing, Credits, Approvals)
 * - 690..900 (00:23–00:30): FinalCTAScreen (Shot 06 — Brand reveal & kodadev.in)
 */
export const KodaLaunchReel: React.FC = () => {
  return (
    <div className="dark w-[1080px] h-[1920px] bg-black text-koda-ink overflow-hidden select-none">
      <Sequence from={0} durationInFrames={120} name="01-KineticTextHook">
        <KineticTextHook />
      </Sequence>

      <Sequence from={120} durationInFrames={570} name="02-DashboardPreview">
        <DashboardPreview />
      </Sequence>

      <Sequence from={690} durationInFrames={210} name="03-FinalCTAScreen">
        <FinalCTAScreen />
      </Sequence>
    </div>
  );
};
