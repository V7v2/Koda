import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

interface ChaosWindow {
  id: string;
  label: string;
  tag: string;
  snippet: string;
  x: number;
  y: number;
  w: number;
  rotate: number;
  appearFrame: number;
}

const CHAOS_WINDOWS: ChaosWindow[] = [
  {
    id: "gpt",
    label: "ChatGPT · Tab 14",
    tag: "CONTEXT LOST",
    snippet: "Sorry, could you paste your architecture rules again?",
    x: 70,
    y: 260,
    w: 580,
    rotate: -4,
    appearFrame: 6,
  },
  {
    id: "claude",
    label: "Claude Console",
    tag: "NEW THREAD",
    snippet: "Rate limit exceeded on project_v2 · Switch workspace",
    x: 410,
    y: 480,
    w: 590,
    rotate: 3.5,
    appearFrame: 16,
  },
  {
    id: "gemini",
    label: "Gemini API Dashboard",
    tag: "QUOTA ALERT",
    snippet: "Separate billing key · Token spend untracked across tabs",
    x: 90,
    y: 1210,
    w: 610,
    rotate: 2.5,
    appearFrame: 26,
  },
  {
    id: "billing",
    label: "Billing Portal (4/4)",
    tag: "4 SUBSCRIPTIONS",
    snippet: "$20/mo + $20/mo + API overage · No shared cap",
    x: 370,
    y: 1410,
    w: 630,
    rotate: -3,
    appearFrame: 36,
  },
  {
    id: "cli",
    label: "Unbounded Agent Shell",
    tag: "NO GATE",
    snippet: "Executing tool call without operator sign-off...",
    x: 160,
    y: 830,
    w: 760,
    rotate: 1.5,
    appearFrame: 52,
  },
];

/**
 * SHOT 01 (00:00–00:04, 120 frames):
 * Kinetic text hook with rapid flashes of disconnected AI tabs that glitch and collapse into darkness.
 */
export const KineticTextHook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Deterministic glitch pulse windows (no Math.random so frame renders stay pure)
  const isGlitching =
    (frame >= 22 && frame <= 26) ||
    (frame >= 48 && frame <= 54) ||
    (frame >= 74 && frame <= 78) ||
    frame >= 94;

  const glitchIntensity = interpolate(frame, [92, 110], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const jitterX = isGlitching ? Math.sin(frame * 19.7) * (14 + glitchIntensity * 38) : 0;
  const jitterY = isGlitching ? Math.cos(frame * 23.3) * (8 + glitchIntensity * 22) : 0;

  // Collapse into darkness at frames 98..118
  const collapseProgress = interpolate(frame, [98, 118], [0, 1], {
    easing: Easing.in(Easing.exp),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const collapseScale = interpolate(collapseProgress, [0, 1], [1, 0.03]);
  const collapseOpacity = interpolate(frame, [110, 119], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Kinetic headline Phase 1: "AI IS EVERYWHERE." (frames 4..55)
  const line1Spring = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 12, stiffness: 240, mass: 0.7 },
  });
  const line1Exit = interpolate(frame, [50, 57], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Kinetic headline Phase 2: "BUT IT'S ALL OVER THE PLACE." (frames 54..108)
  const line2Spring = spring({
    frame: Math.max(0, frame - 54),
    fps,
    config: { damping: 11, stiffness: 230, mass: 0.75 },
  });
  const line2Scale = interpolate(line2Spring, [0, 1], [1.22, 1]);

  // Camera zoom punch during hook
  const cameraScale = interpolate(frame, [0, 96], [1.06, 1.0], {
    easing: Easing.out(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      {/* Subtle electric-blue grid + dark vignette */}
      <div
        className="absolute inset-0 koda-grid-bg"
        style={{
          opacity: (1 - collapseProgress) * 0.65,
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 48%, rgba(37, 99, 235, 0.22) 0%, rgba(0, 0, 0, 0.94) 68%)",
          opacity: 1 - collapseProgress,
        }}
      />

      {/* Imploding chaos stage */}
      <div
        className="relative w-full h-full will-change-transform"
        style={{
          opacity: collapseOpacity,
          transform: `translate3d(${jitterX}px, ${jitterY}px, 0) scale(${
            cameraScale * collapseScale
          })`,
        }}
      >
        {/* Disconnected AI Windows / Tabs */}
        {CHAOS_WINDOWS.map((win, idx) => {
          const local = frame - win.appearFrame;
          if (local < 0) return null;

          const pop = spring({
            frame: local,
            fps,
            config: { damping: 14, stiffness: 260, mass: 0.6 },
          });
          const flashFlicker =
            local < 5 && local % 2 === 1 ? 0.35 : 0.92;
          const pullToCenter = collapseProgress;
          const curX = interpolate(pullToCenter, [0, 1], [win.x, 540 - win.w / 2]);
          const curY = interpolate(pullToCenter, [0, 1], [win.y, 900]);
          const winJitter = isGlitching ? Math.sin(frame * (idx + 7)) * 12 : 0;

          return (
            <div
              key={win.id}
              className="absolute rounded-2xl border border-white/20 bg-zinc-950/95 p-5 shadow-[0_20px_50px_rgba(0,0,0,0.9)]"
              style={{
                left: curX + winJitter,
                top: curY,
                width: win.w,
                opacity: Math.min(1, pop) * flashFlicker,
                transform: `rotate(${win.rotate}deg) scale(${interpolate(
                  pop,
                  [0, 1],
                  [0.82, 1]
                )})`,
              }}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-white/30" />
                  <span className="w-2.5 h-2.5 rounded-full bg-white/20" />
                  <span className="font-mono text-[16px] font-bold text-zinc-200 tracking-tight">
                    {win.label}
                  </span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full font-mono text-[13px] font-bold tracking-wider bg-amber-500/15 text-amber-400 border border-amber-400/35">
                  {win.tag}
                </span>
              </div>
              <p className="font-mono text-[17px] text-zinc-400 leading-snug">
                {win.snippet}
              </p>
            </div>
          );
        })}

        {/* Chromatic Glitch Scanlines */}
        {isGlitching && (
          <div className="absolute inset-0 pointer-events-none z-20">
            <div
              className="absolute inset-x-0 h-[14px] bg-neon-blue/35 mix-blend-screen"
              style={{ top: `${((frame * 97) % 85) + 5}%` }}
            />
            <div
              className="absolute inset-x-0 h-[6px] bg-white/40"
              style={{ top: `${((frame * 53) % 80) + 10}%` }}
            />
          </div>
        )}

        {/* Kinetic Hook Center Typography */}
        <div className="absolute inset-0 flex flex-col items-center justify-center px-10 text-center z-30">
          {frame < 57 && (
            <div
              className="px-8 py-6 rounded-3xl bg-black/80 border border-sky-400/40 shadow-[0_0_60px_rgba(0,212,255,0.28)] backdrop-blur-md"
              style={{
                opacity: line1Exit * Math.min(1, line1Spring * 1.6),
                transform: `translate3d(0, ${interpolate(
                  line1Spring,
                  [0, 1],
                  [48, 0]
                )}px, 0) scale(${interpolate(line1Spring, [0, 1], [0.85, 1])})`,
              }}
            >
              <span className="block font-mono text-[20px] tracking-[0.22em] text-sky-400 uppercase mb-2">
                Fragmented Stack
              </span>
              <h1 className="font-sans font-extrabold text-[88px] leading-[0.94] tracking-[-0.035em] text-white uppercase">
                AI IS
                <br />
                <span className="neon-text-blue">EVERYWHERE.</span>
              </h1>
            </div>
          )}

          {frame >= 54 && (
            <div
              className="px-8 py-7 rounded-3xl bg-black/85 border border-white/25 shadow-[0_0_80px_rgba(0,0,0,0.95)] backdrop-blur-md"
              style={{
                opacity: Math.min(1, line2Spring * 1.5),
                transform: `scale(${line2Scale})`,
              }}
            >
              <span className="block font-mono text-[19px] tracking-[0.2em] text-amber-400 uppercase mb-3">
                5 Tabs · 4 Keys · 0 Control
              </span>
              <h1 className="font-sans font-extrabold text-[78px] leading-[0.96] tracking-[-0.035em] text-white uppercase">
                BUT IT&apos;S ALL
                <br />
                <span className="neon-text-blue">OVER THE PLACE.</span>
              </h1>
            </div>
          )}
        </div>
      </div>

      {/* Blackout flash right before Shot 02 */}
      {frame >= 116 && <div className="absolute inset-0 bg-black z-40" />}
    </div>
  );
};
