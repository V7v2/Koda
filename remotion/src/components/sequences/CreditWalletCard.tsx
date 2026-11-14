import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig } from "../CameraRig";
import { KineticCaptions } from "../KineticCaptions";

interface LedgerRow {
  type: string;
  desc: string;
  amount: string;
  after: string;
  appearFrame: number;
}

const LEDGER_ROWS: LedgerRow[] = [
  {
    type: "RESERVE_HOLD",
    desc: "Pre-flight reservation · Claude Sonnet turn",
    amount: "-₹14.50",
    after: "₹484.50",
    appearFrame: 20,
  },
  {
    type: "SETTLE_TURN",
    desc: "Actual usage settled · 1,840 tokens",
    amount: "-₹9.20",
    after: "₹489.80",
    appearFrame: 46,
  },
  {
    type: "CAP_GUARD",
    desc: "Monthly spending ceiling locked at ₹500.00",
    amount: "ENFORCED",
    after: "402 GATE",
    appearFrame: 76,
  },
];

/**
 * SHOT 04 (00:13–00:18, 150 frames):
 * Wallet balance, transaction ledger, AI usage reservation, and spending limit lock.
 */
export const CreditWalletCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Two-phase reservation animation:
  // 0..25: 499.00 available, 0.00 reserved
  // 25..65: 14.50 reserved in flight, 484.50 available
  // 65..100: settled at 9.20 -> 489.80 available, 0.00 reserved
  const reserveRamp = interpolate(frame, [18, 34], [0, 14.5], {
    easing: Easing.out(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const settleDrop = interpolate(frame, [54, 72], [0, 14.5], {
    easing: Easing.inOut(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const reservedValue = Math.max(0, reserveRamp - settleDrop);

  const availableValue =
    frame < 54
      ? 499.0 - reserveRamp
      : interpolate(frame, [54, 72], [484.5, 489.8], {
          easing: Easing.out(Easing.cubic),
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });

  // Spending limit lock animation (frames 76..125)
  const limitFill = interpolate(frame, [45, 92], [38, 72], {
    easing: Easing.out(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const lockSpring = spring({
    frame: Math.max(0, frame - 90),
    fps,
    config: { damping: 12, stiffness: 240, mass: 0.7 },
  });
  const isLocked = frame >= 90;

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      <div className="absolute inset-0 koda-grid-bg opacity-50" />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 50% 48%, rgba(0, 212, 255, 0.16) 0%, rgba(0, 0, 0, 0.96) 68%)",
        }}
      />

      <KineticCaptions
        eyebrow="Controlled Spending"
        beats={[
          { text: "YOUR CREDITS.", startFrame: 0, endFrame: 72 },
          { text: "YOUR CONTROL.", accent: true, startFrame: 74, endFrame: 148 },
        ]}
      />

      <CameraRig
        startScale={1.08}
        endScale={1.0}
        driftScale={0.025}
        tiltX={4}
        tiltY={-3}
        enterFrames={20}
        exitStartFrame={138}
        exitDuration={12}
      >
        <div className="w-full h-full flex flex-col items-center justify-center px-10 pt-44 pb-16">
          <div className="w-full max-w-[920px] rounded-3xl koda-card neon-border-blue p-8 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-5">
              <div>
                <div className="font-mono text-[14px] tracking-[0.16em] uppercase text-sky-400 mb-1">
                  Usage, Limits &amp; Prepaid Wallet
                </div>
                <h3 className="font-sans font-bold text-[30px] text-white tracking-tight">
                  Two-Phase Credit Reservation
                </h3>
              </div>
              <span className="px-3.5 py-1.5 rounded-full bg-white/5 border border-white/15 font-mono text-[13px] text-zinc-300">
                PREPAID · NO SURPRISE BILLS
              </span>
            </div>

            {/* Balance Grid (matching settings-components.js renderUsageSection) */}
            <div className="grid grid-cols-3 gap-4">
              <div className="rounded-2xl bg-black/75 border border-white/15 p-5">
                <span className="block font-mono text-[13px] uppercase text-zinc-400 mb-2">
                  Available Balance
                </span>
                <div className="font-mono font-extrabold text-[36px] text-white tracking-tight">
                  ₹{availableValue.toFixed(2)}
                </div>
              </div>

              <div
                className={`rounded-2xl p-5 border ${
                  reservedValue > 0.1
                    ? "bg-sky-500/10 border-sky-400 shadow-[0_0_24px_rgba(0,212,255,0.25)]"
                    : "bg-black/75 border-white/15"
                }`}
              >
                <span className="block font-mono text-[13px] uppercase text-sky-300 mb-2">
                  Reserved in Flight
                </span>
                <div className="font-mono font-extrabold text-[36px] text-sky-300 tracking-tight">
                  ₹{reservedValue.toFixed(2)}
                </div>
              </div>

              <div className="rounded-2xl bg-black/75 border border-white/15 p-5">
                <span className="block font-mono text-[13px] uppercase text-zinc-400 mb-2">
                  Budget Mode
                </span>
                <div className="font-mono font-extrabold text-[28px] text-zinc-100 mt-1">
                  HARD CAP
                </div>
              </div>
            </div>

            {/* Transaction Ledger */}
            <div className="rounded-2xl border border-white/12 bg-black/70 overflow-hidden">
              <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
                <span className="font-mono text-[13px] uppercase tracking-wider text-zinc-400">
                  Wallet Transaction Ledger
                </span>
                <span className="font-mono text-[13px] text-sky-400">
                  APPEND-ONLY
                </span>
              </div>

              <div className="divide-y divide-white/10">
                {LEDGER_ROWS.map((row) => {
                  const local = frame - row.appearFrame;
                  const rowSpring = spring({
                    frame: Math.max(0, local),
                    fps,
                    config: { damping: 16, stiffness: 200, mass: 0.7 },
                  });
                  if (local < 0) return null;

                  return (
                    <div
                      key={row.type}
                      className="px-5 py-4 flex items-center justify-between gap-4"
                      style={{
                        opacity: Math.min(1, rowSpring * 1.6),
                        transform: `translate3d(0, ${interpolate(
                          rowSpring,
                          [0, 1],
                          [18, 0]
                        )}px, 0)`,
                      }}
                    >
                      <div className="flex items-center gap-4">
                        <span className="px-2.5 py-1 rounded-md bg-white/5 border border-white/15 font-mono text-[13px] font-bold text-sky-300">
                          {row.type}
                        </span>
                        <span className="font-sans text-[18px] text-zinc-200">
                          {row.desc}
                        </span>
                      </div>
                      <div className="text-right font-mono">
                        <div className="text-[17px] font-bold text-white">
                          {row.amount}
                        </div>
                        <div className="text-[13px] text-zinc-400">
                          {row.after}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Spending Limit Lock Bar */}
            <div
              className={`rounded-2xl p-6 border ${
                isLocked
                  ? "bg-sky-500/10 border-sky-400 shadow-[0_0_32px_rgba(0,212,255,0.28)]"
                  : "bg-zinc-950 border-white/15"
              }`}
              style={{
                transform: isLocked
                  ? `scale(${interpolate(lockSpring, [0, 1], [0.97, 1])})`
                  : undefined,
              }}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                      isLocked
                        ? "bg-neon-blue text-black border-neon-blue"
                        : "bg-white/5 text-zinc-300 border-white/15"
                    }`}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="11" width="18" height="11" rx="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </div>
                  <div>
                    <div className="font-sans font-bold text-[20px] text-white">
                      Spending Limit Protection
                    </div>
                    <div className="font-mono text-[14px] text-zinc-400">
                      ₹360.00 / ₹500.00 monthly cap · HTTP 402 fail-closed gate
                    </div>
                  </div>
                </div>

                <span
                  className={`px-4 py-1.5 rounded-full font-mono text-[14px] font-bold tracking-wider ${
                    isLocked
                      ? "bg-neon-blue text-black shadow-[0_0_18px_rgba(0,212,255,0.6)]"
                      : "bg-white/10 text-zinc-300"
                  }`}
                >
                  {isLocked ? "LIMIT LOCKED" : "MONITORING"}
                </span>
              </div>

              <div className="w-full h-3.5 rounded-full bg-black border border-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-600 via-sky-400 to-neon-blue shadow-[0_0_14px_#00D4FF]"
                  style={{ width: `${limitFill}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </CameraRig>
    </div>
  );
};
