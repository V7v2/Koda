import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig } from "../CameraRig";
import { KodaLogo } from "../KodaLogo";
import { KineticCaptions } from "../KineticCaptions";

const PROMPT_TEXT = "Audit auth middleware & verify token reservation policy";
const STREAM_TEXT =
  "Loaded 2 pinned workspace notes (~170 tok). Middleware enforces fail-closed operator gates and two-phase credit reservation before dispatch.";

/**
 * SHOT 02 (00:04–00:08, 120 frames):
 * Koda logo materializes, camera pushes into Koda Workspace chat UI with prompt typing & streaming response.
 */
export const WorkspaceIntroCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Logo materialization (frames 0..28)
  const logoSpring = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 180, mass: 0.8 },
  });
  const pulseRing = interpolate(frame, [4, 42], [0.6, 2.1], {
    easing: Easing.out(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const pulseOpacity = interpolate(frame, [4, 42], [0.75, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Card entrance (frames 12..120)
  const cardSpring = spring({
    frame: Math.max(0, frame - 12),
    fps,
    config: { damping: 16, stiffness: 135, mass: 0.9 },
  });

  // Typing animation (frames 24..64)
  const typedCount = Math.floor(
    interpolate(frame, [24, 62], [0, PROMPT_TEXT.length], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    })
  );
  const typedPrompt = PROMPT_TEXT.slice(0, typedCount);

  // Streaming response (frames 66..112)
  const streamCount = Math.floor(
    interpolate(frame, [66, 110], [0, STREAM_TEXT.length], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    })
  );
  const streamedResponse = STREAM_TEXT.slice(0, streamCount);
  const showResponseCard = frame >= 64;
  const cursorVisible = Math.floor(frame / 8) % 2 === 0;

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      {/* Subtle electric-blue ambient radial */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 50% 42%, rgba(0, 212, 255, 0.16) 0%, rgba(0, 0, 0, 0.96) 66%)",
        }}
      />

      <KineticCaptions
        eyebrow="Workspace Reveal"
        beats={[
          { text: "MEET KODA.", startFrame: 0, endFrame: 56 },
          { text: "YOUR AI WORKSPACE.", accent: true, startFrame: 58, endFrame: 118 },
        ]}
      />

      <CameraRig
        startScale={1.14}
        endScale={1.0}
        driftScale={0.03}
        tiltX={5}
        tiltY={-4}
        enterFrames={28}
        exitStartFrame={108}
        exitDuration={12}
      >
        <div className="w-full h-full flex flex-col items-center justify-center px-10 pt-44 pb-20">
          {/* Logo Materialization Header */}
          <div className="relative flex items-center justify-center mb-8">
            <div
              className="absolute rounded-[28%] border-2 border-neon-blue pointer-events-none"
              style={{
                width: 96,
                height: 96,
                opacity: pulseOpacity,
                transform: `scale(${pulseRing})`,
              }}
            />
            <div
              style={{
                opacity: Math.min(1, logoSpring * 1.5),
                transform: `scale(${interpolate(logoSpring, [0, 1], [0.65, 1])})`,
              }}
            >
              <KodaLogo size={88} withWordmark wordmarkText="koda" glowIntensity={0.85} />
            </div>
          </div>

          {/* Real Koda Workspace Shell Card */}
          <div
            className="w-full max-w-[920px] rounded-3xl koda-card neon-border-blue overflow-hidden"
            style={{
              opacity: Math.min(1, cardSpring * 1.4),
              transform: `translate3d(0, ${interpolate(cardSpring, [0, 1], [64, 0])}px, 0)`,
            }}
          >
            {/* Top Bar (matching app.html / 1440_workspace_chat.png) */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-black/70">
              <div className="flex items-center gap-3.5">
                <KodaLogo size={36} glowIntensity={0.2} />
                <span className="font-sans font-bold text-[24px] tracking-[-0.03em] text-white">
                  koda
                </span>
                <span className="px-3 py-1 rounded-lg bg-white/5 border border-white/10 font-mono text-[15px] text-zinc-400">
                  #SESS_402DD9
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="px-3 py-1 rounded-full border border-sky-400/40 bg-sky-500/10 font-mono text-[14px] text-sky-300">
                  Inspector · Memory 2
                </span>
              </div>
            </div>

            {/* Pinned Context Strip (matching Inspector Memory card) */}
            <div className="px-6 py-4 border-b border-white/10 bg-zinc-950/60 flex items-center justify-between gap-4">
              <div>
                <div className="font-mono text-[13px] uppercase tracking-[0.14em] text-sky-400 mb-1">
                  Pinned Workspace Memory · Injected
                </div>
                <div className="font-sans text-[19px] font-semibold text-zinc-100">
                  Multi-Provider Adapter &amp; Tool Gate Policy
                </div>
              </div>
              <span className="shrink-0 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/15 font-mono text-[15px] text-zinc-300">
                ~170 tok / 8,000
              </span>
            </div>

            {/* Conversation Canvas */}
            <div className="p-6 space-y-5 min-h-[450px] flex flex-col justify-between bg-black/55">
              <div className="space-y-5">
                {/* User Message */}
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl bg-zinc-900 border border-white/15 px-5 py-4">
                    <div className="font-mono text-[13px] uppercase tracking-wider text-zinc-400 mb-1.5">
                      Operator
                    </div>
                    <p className="font-sans text-[22px] text-white leading-snug">
                      {typedPrompt || "\u00A0"}
                      {frame < 65 && cursorVisible && (
                        <span className="inline-block w-[3px] h-[22px] bg-neon-blue ml-1 align-middle" />
                      )}
                    </p>
                  </div>
                </div>

                {/* Streaming Koda Response */}
                {showResponseCard && (
                  <div className="rounded-2xl bg-zinc-950/95 border border-sky-400/35 px-6 py-5 shadow-[0_0_30px_rgba(0,212,255,0.12)]">
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-neon-blue shadow-[0_0_10px_#00D4FF]" />
                        <span className="font-sans font-bold text-[19px] text-white">
                          Koda
                        </span>
                        <span className="font-mono text-[14px] text-sky-300">
                          SSE Stream · Active
                        </span>
                      </div>
                      <span className="font-mono text-[13px] text-zinc-400">
                        AUTO ROUTED
                      </span>
                    </div>
                    <p className="font-sans text-[22px] text-zinc-200 leading-relaxed">
                      {streamedResponse}
                      {cursorVisible && (
                        <span className="inline-block w-[3px] h-[22px] bg-neon-blue ml-1 align-middle" />
                      )}
                    </p>
                  </div>
                )}
              </div>

              {/* Bottom Pill Composer (matching app.html) */}
              <div className="rounded-2xl border border-white/15 bg-zinc-950 px-4 py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="px-3.5 py-1.5 rounded-full bg-white text-black font-sans font-bold text-[15px]">
                    Auto
                  </span>
                  <span className="px-3.5 py-1.5 rounded-full text-zinc-400 font-sans font-medium text-[15px]">
                    Single
                  </span>
                  <span className="px-3.5 py-1.5 rounded-full text-zinc-400 font-sans font-medium text-[15px]">
                    Debate
                  </span>
                </div>
                <div className="flex-1 font-sans text-[18px] text-zinc-500 truncate">
                  Ask anything...
                </div>
                <div className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center font-bold text-[18px]">
                  ↑
                </div>
              </div>
            </div>
          </div>
        </div>
      </CameraRig>
    </div>
  );
};
