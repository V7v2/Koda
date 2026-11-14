import React from "react";
import { Sequence } from "remotion";
import { WorkspaceIntroCard } from "./WorkspaceIntroCard";
import { ModelRoutingCard } from "./ModelRoutingCard";
import { CreditWalletCard } from "./CreditWalletCard";
import { ApprovalGateCard } from "./ApprovalGateCard";

/**
 * Modular Dashboard Preview container orchestrating Shots 02–05 (570 frames = 19s)
 * using Koda's real workspace, routing, wallet, and approval gate UI cards.
 */
export const DashboardPreview: React.FC = () => {
  return (
    <div className="relative w-full h-full bg-black">
      {/* SHOT 02 — Introducing Koda (00:04–00:08, 120 frames) */}
      <Sequence from={0} durationInFrames={120} name="Shot02-WorkspaceIntro">
        <WorkspaceIntroCard />
      </Sequence>

      {/* SHOT 03 — Feature 01: Intelligent AI Routing (00:08–00:13, 150 frames) */}
      <Sequence from={120} durationInFrames={150} name="Shot03-ModelRouting">
        <ModelRoutingCard />
      </Sequence>

      {/* SHOT 04 — Feature 02: Controlled Spending Wallet (00:13–00:18, 150 frames) */}
      <Sequence from={270} durationInFrames={150} name="Shot04-CreditWallet">
        <CreditWalletCard />
      </Sequence>

      {/* SHOT 05 — Feature 03: Governed Execution Gate (00:18–00:23, 150 frames) */}
      <Sequence from={420} durationInFrames={150} name="Shot05-ApprovalGate">
        <ApprovalGateCard />
      </Sequence>
    </div>
  );
};
