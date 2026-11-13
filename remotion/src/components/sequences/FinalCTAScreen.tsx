import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { KodaLogo } from "../KodaLogo";

const CONVERGE_SHARDS = [
  { label: "Workspace", x: -340, y: -480, rotate: -10 },
  { label: "Auto / Manual", x: 340, y: -420, rotate: 9 },
  { label: "Credit Cap", x: -320, y: 420, rotate: 8 },
  { label: "Approval Gate", x: 330, y: 460, rotate: -8 },
];

/**
 * SHOT 06 (00:23–00:30, 210 frames):
 * UI elements converge into the Koda logo, electric-blue light streaks,
 * "LESS CHAOS. MORE CONTROL." -> KODA DEV / Your AI. Your Workspace. Your Control. / kodadev.in
 */
export const FinalCTAScreen: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Phase A (frames 0..88): UI shards converge into center + "LESS CHAOS. MORE CONTROL."
  const convergeProgress = interpolate(frame, [4, 46], [0, 1], {
    easing: Easing.inOut(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const shardOpacity = interpolate(frame, [34, 50], [0.9, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const chaosSpring = spring({
    frame: Math.max(0, frame - 10),
    fps,
    config: { damping: 14, stiffness: 200, mass: 0.75 },
  });
  const chaosExit = interpolate(frame, [80, 94], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Phase B (frames 88..210): Final Brand Lockup & CTA
  const brandSpring = spring({
    frame: Math.max(0, frame - 90),
    fps,
    config: { damping: 14, stiffness: 150, mass: 0.9 },
  });
  const ctaSpring = spring({
    frame: Math.max(0, frame - 114),
    fps,
    config: { damping: 13, stiffness: 180, mass: 0.8 },
  });

  // Subtle continuous camera push during final lockup
  const cameraScale = interpolate(frame, [90, 210], [0.96, 1.03], {
    easing: Easing.out(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Electric-blue light streaks sweeping across canvas
  const streak1X = interpolate(frame, [0, 140], [-700, 1500], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const streak2X = interpolate(frame, [60, 200], [1500, -700], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      {/* Studio Backdrop */}
      <div className="absolute inset-0 koda-grid-bg opacity-45" />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 50% 48%, rgba(0, 212, 255, 0.2) 0%, rgba(0, 0, 0, 0.97) 64%)",
        }}
      />

      {/* Electric-Blue Light Streaks */}
      <div
        className="absolute top-[30%] w-[620px] h-[3px] bg-gradient-to-r from-transparent via-neon-blue to-transparent opacity-65 pointer-events-none"
        style={{
          transform: `translate3d(${streak1X}px, 0, 0) rotate(-18deg)`,
          boxShadow: "0 0 24px rgba(0, 212, 255, 0.8)",
        }}
      />
      <div
        className="absolute top-[66%] w-[560px] h-[2px] bg-gradient-to-r from-transparent via-sky-400 to-transparent opacity-55 pointer-events-none"
        style={{
          transform: `translate3d(${streak2X}px, 0, 0) rotate(-18deg)`,
          boxShadow: "0 0 20px rgba(56, 189, 248, 0.7)",
        }}
      />

      {/* Converging UI Card Shards */}
      {frame < 54 &&
        CONVERGE_SHARDS.map((shard) => {
          const x = interpolate(convergeProgress, [0, 1], [shard.x, 0]);
          const y = interpolate(convergeProgress, [0, 1], [shard.y, 0]);
          const rot = interpolate(convergeProgress, [0, 1], [shard.rotate, 0]);
          const sc = interpolate(convergeProgress, [0, 1], [1, 0.25]);

          return (
            <div
              key={shard.label}
              className="absolute left-1/2 top-1/2 -ml-[150px] -mt-[65px] w-[300px] h-[130px] rounded-2xl koda-card neon-border-blue flex items-center justify-center pointer-events-none"
              style={{
                opacity: shardOpacity,
                transform: `translate3d(${x}px, ${y}px, 0) rotate(${rot}deg) scale(${sc})`,
              }}
            >
              <span className="font-mono text-[18px] font-bold tracking-wider uppercase text-sky-300">
                {shard.label}
              </span>
            </div>
          );
        })}

      {/* Phase A: LESS CHAOS. MORE CONTROL. */}
      {frame < 95 && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center px-10 text-center z-20"
          style={{
            opacity: chaosExit * Math.min(1, chaosSpring * 1.6),
            transform: `scale(${interpolate(chaosSpring, [0, 1], [0.88, 1])})`,
          }}
        >
          <div className="mb-8">
            <KodaLogo size={108} glowIntensity={0.9} />
          </div>
          <h1 className="font-sans font-extrabold text-[84px] leading-[0.95] tracking-[-0.035em] text-white uppercase">
            LESS CHAOS.
            <br />
            <span className="neon-text-blue">MORE CONTROL.</span>
          </h1>
        </div>
      )}

      {/* Phase B: Final Brand Lockup + kodadev.in CTA */}
      {frame >= 88 && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center px-12 text-center z-30 will-change-transform"
          style={{
            opacity: Math.min(1, brandSpring * 1.5),
            transform: `scale(${cameraScale})`,
          }}
        >
          {/* Canonical Koda Squircle Logo */}
          <div
            className="mb-10"
            style={{
              transform: `scale(${interpolate(brandSpring, [0, 1], [0.75, 1])})`,
            }}
          >
            <KodaLogo size={160} glowIntensity={1.1} />
          </div>

          <div className="font-mono text-[20px] font-bold tracking-[0.26em] text-sky-400 uppercase mb-4">
            KODA DEV
          </div>

          <h2 className="font-sans font-extrabold text-[62px] leading-[1.04] tracking-[-0.03em] text-white mb-10">
            Your AI.
            <br />
            Your Workspace.
            <br />
            <span className="neon-text-blue">Your Control.</span>
          </h2>

          {/* Glowing CTA URL Pill */}
          <div
            className="px-10 py-5 rounded-full bg-black border-2 border-neon-blue shadow-[0_0_48px_rgba(0,212,255,0.45)] mb-12"
            style={{
              opacity: Math.min(1, ctaSpring * 1.6),
              transform: `translate3d(0, ${interpolate(
                ctaSpring,
                [0, 1],
                [28, 0]
              )}px, 0) scale(${interpolate(ctaSpring, [0, 1], [0.92, 1])})`,
            }}
          >
            <span className="font-mono font-bold text-[36px] tracking-[0.06em] text-white">
              kodadev.in
            </span>
          </div>

          {/* Grounded Product Pillars */}
          <div
            className="flex flex-wrap items-center justify-center gap-3"
            style={{
              opacity: Math.min(1, ctaSpring * 1.2),
            }}
          >
            {["Multiple Models", "Prepaid Credits", "Human Tool Gates"].map(
              (pill) => (
                <span
                  key={pill}
                  className="px-4 py-2 rounded-full bg-white/5 border border-white/15 font-mono text-[16px] text-zinc-300"
                >
                  {pill}
                </span>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};
