import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig } from "../CameraRig";
import { KineticCaptions } from "../KineticCaptions";

interface ProviderNode {
  id: string;
  name: string;
  model: string;
  badge: string;
  metrics: string;
}

const PROVIDERS: ProviderNode[] = [
  {
    id: "openai",
    name: "OpenAI",
    model: "GPT-4o",
    badge: "GENERAL",
    metrics: "Reasoning · 94",
  },
  {
    id: "anthropic",
    name: "Anthropic",
    model: "Claude Sonnet",
    badge: "CODING",
    metrics: "Coding · 97",
  },
  {
    id: "gemini",
    name: "Google Gemini",
    model: "Gemini 2.5",
    badge: "RESEARCH",
    metrics: "Context · 96",
  },
];

/**
 * SHOT 03 (00:08–00:13, 150 frames):
 * Model selector with OpenAI, Anthropic, Gemini + animated routing flow.
 * Highlights AUTO mode first, then flashes MANUAL mode.
 */
export const ModelRoutingCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const isManualMode = frame >= 86;
  const flashOpacity =
    frame >= 84 && frame <= 92
      ? interpolate(frame, [84, 88, 92], [0, 0.7, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 0;

  // Routing packet travel (0..1)
  const packetProgress = interpolate(frame, [16, 68], [0, 1], {
    easing: Easing.inOut(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const manualPacketProgress = interpolate(frame, [94, 134], [0, 1], {
    easing: Easing.out(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const activeProviderIndex = isManualMode ? 2 : 1; // Auto selects Claude Sonnet (1), Manual pins Gemini 2.5 (2)

  const toggleSpring = spring({
    frame: isManualMode ? frame - 86 : frame,
    fps,
    config: { damping: 14, stiffness: 220, mass: 0.7 },
  });

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      <div
        className="absolute inset-0 koda-grid-bg opacity-55"
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 50% 52%, rgba(37, 99, 235, 0.2) 0%, rgba(0, 0, 0, 0.95) 68%)",
        }}
      />

      {/* Mode Switch Flash */}
      {flashOpacity > 0 && (
        <div
          className="absolute inset-0 bg-sky-400/20 z-40 pointer-events-none"
          style={{ opacity: flashOpacity }}
        />
      )}

      <KineticCaptions
        eyebrow="Intelligent Routing"
        beats={[
          { text: "ONE WORKSPACE.", startFrame: 0, endFrame: 72 },
          { text: "MULTIPLE AI MODELS.", accent: true, startFrame: 74, endFrame: 148 },
        ]}
      />

      <CameraRig
        startScale={1.1}
        endScale={1.0}
        driftScale={0.03}
        tiltX={-4}
        tiltY={4}
        enterFrames={22}
        exitStartFrame={138}
        exitDuration={12}
      >
        <div className="w-full h-full flex flex-col items-center justify-center px-10 pt-44 pb-16">
          <div className="w-full max-w-[920px] rounded-3xl koda-card neon-border-blue p-8 space-y-7">
            {/* Header + AUTO / MANUAL Toggle */}
            <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-6">
              <div>
                <div className="font-mono text-[14px] tracking-[0.16em] uppercase text-sky-400 mb-1">
                  Account Center · Routing Policy
                </div>
                <h3 className="font-sans font-bold text-[30px] text-white tracking-tight">
                  Multi-Provider Execution Engine
                </h3>
              </div>

              {/* Mode Switch Pill */}
              <div className="flex items-center p-1.5 rounded-full bg-black border border-white/15">
                <div
                  className={`px-5 py-2 rounded-full font-mono text-[16px] font-bold tracking-wider transition-colors ${
                    !isManualMode
                      ? "bg-neon-blue text-black shadow-[0_0_24px_rgba(0,212,255,0.65)]"
                      : "text-zinc-400"
                  }`}
                >
                  AUTO
                </div>
                <div
                  className={`px-5 py-2 rounded-full font-mono text-[16px] font-bold tracking-wider transition-colors ${
                    isManualMode
                      ? "bg-white text-black shadow-[0_0_24px_rgba(255,255,255,0.5)]"
                      : "text-zinc-400"
                  }`}
                  style={{
                    transform: isManualMode
                      ? `scale(${interpolate(toggleSpring, [0, 1], [1.14, 1])})`
                      : undefined,
                  }}
                >
                  MANUAL
                </div>
              </div>
            </div>

            {/* Request Flow Visualization */}
            <div className="relative rounded-2xl bg-black/75 border border-white/10 p-6">
              <div className="flex items-center justify-between">
                <div className="px-4 py-3 rounded-xl bg-zinc-900 border border-white/15">
                  <div className="font-mono text-[12px] text-zinc-400 uppercase">
                    Incoming Turn
                  </div>
                  <div className="font-sans font-semibold text-[19px] text-white">
                    {isManualMode ? "Deep Research Synthesis" : "Refactor Go Router"}
                  </div>
                </div>

                {/* Animated Routing Beam */}
                <div className="flex-1 mx-5 relative h-[4px] bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-sky-500 to-neon-blue shadow-[0_0_16px_#00D4FF]"
                    style={{
                      width: `${
                        (isManualMode ? manualPacketProgress : packetProgress) * 100
                      }%`,
                    }}
                  />
                </div>

                <div className="px-4 py-3 rounded-xl bg-sky-500/10 border border-sky-400/50">
                  <div className="font-mono text-[12px] text-sky-300 uppercase">
                    {isManualMode ? "Pinned Target" : "Router Score"}
                  </div>
                  <div className="font-mono font-bold text-[18px] text-white">
                    {isManualMode ? "MANUAL · GEMINI 2.5" : "AUTO · CLAUDE SONNET"}
                  </div>
                </div>
              </div>
            </div>

            {/* Provider Selector Cards */}
            <div className="grid grid-cols-1 gap-4">
              {PROVIDERS.map((p, idx) => {
                const cardPop = spring({
                  frame: Math.max(0, frame - (8 + idx * 6)),
                  fps,
                  config: { damping: 15, stiffness: 190, mass: 0.7 },
                });
                const isSelected = idx === activeProviderIndex;

                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl p-5 border flex items-center justify-between ${
                      isSelected
                        ? "bg-sky-500/10 border-sky-400 shadow-[0_0_32px_rgba(0,212,255,0.22)]"
                        : "bg-zinc-950/80 border-white/12 opacity-65"
                    }`}
                    style={{
                      transform: `translate3d(0, ${interpolate(
                        cardPop,
                        [0, 1],
                        [24, 0]
                      )}px, 0) scale(${isSelected ? 1.02 : 1})`,
                    }}
                  >
                    <div className="flex items-center gap-4">
                      <div
                        className={`w-4 h-4 rounded-full ${
                          isSelected
                            ? "bg-neon-blue shadow-[0_0_14px_#00D4FF]"
                            : "bg-zinc-700"
                        }`}
                      />
                      <div>
                        <div className="flex items-center gap-3">
                          <span className="font-sans font-bold text-[24px] text-white">
                            {p.name}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-white/10 font-mono text-[13px] text-zinc-200">
                            {p.model}
                          </span>
                        </div>
                        <div className="font-mono text-[15px] text-zinc-400 mt-1">
                          {p.metrics}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`px-3.5 py-1.5 rounded-full font-mono text-[14px] font-bold ${
                          isSelected
                            ? "bg-neon-blue text-black"
                            : "bg-white/5 text-zinc-400 border border-white/10"
                        }`}
                      >
                        {isSelected
                          ? isManualMode
                            ? "PINNED MANUAL"
                            : "AUTO SELECTED"
                          : p.badge}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </CameraRig>
    </div>
  );
};
