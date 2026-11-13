import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig } from "../CameraRig";
import { KineticCaptions } from "../KineticCaptions";

/**
 * SHOT 05 (00:18–00:23, 150 frames):
 * Agent action request, approval modal, and operator approval status transition.
 * Focuses strictly on the approval gate itself (not simulated external actions).
 */
export const ApprovalGateCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Modal pops in around frame 18
  const modalSpring = spring({
    frame: Math.max(0, frame - 16),
    fps,
    config: { damping: 14, stiffness: 190, mass: 0.8 },
  });

  // Cursor moves toward Approve button (frames 46..80) and clicks at frame 84
  const cursorProgress = interpolate(frame, [44, 78], [0, 1], {
    easing: Easing.out(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const cursorX = interpolate(cursorProgress, [0, 1], [120, 0]);
  const cursorY = interpolate(cursorProgress, [0, 1], [90, 0]);

  const isClicked = frame >= 84 && frame <= 91;
  const isApproved = frame >= 88;

  const approveSpring = spring({
    frame: Math.max(0, frame - 88),
    fps,
    config: { damping: 12, stiffness: 230, mass: 0.7 },
  });

  const rippleScale = interpolate(frame, [86, 114], [0.4, 2.2], {
    easing: Easing.out(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const rippleOpacity = interpolate(frame, [86, 114], [0.7, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      <div className="absolute inset-0 koda-grid-bg opacity-55" />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isApproved
            ? "radial-gradient(circle at 50% 50%, rgba(0, 212, 255, 0.22) 0%, rgba(0, 0, 0, 0.96) 66%)"
            : "radial-gradient(circle at 50% 50%, rgba(245, 158, 11, 0.14) 0%, rgba(0, 0, 0, 0.96) 66%)",
        }}
      />

      <KineticCaptions
        eyebrow="Governed Execution"
        beats={[
          { text: "AI THAT DOESN'T RUN WILD.", startFrame: 0, endFrame: 72 },
          { text: "YOU STAY IN CONTROL.", accent: true, startFrame: 74, endFrame: 148 },
        ]}
      />

      <CameraRig
        startScale={1.1}
        endScale={1.0}
        driftScale={0.025}
        tiltX={-3}
        tiltY={-4}
        enterFrames={22}
        exitStartFrame={138}
        exitDuration={12}
      >
        <div className="w-full h-full flex flex-col items-center justify-center px-10 pt-44 pb-16">
          {/* Background Inspector Frame (matching 1440_inspector_approvals.png) */}
          <div className="w-full max-w-[920px] rounded-3xl koda-card border border-white/15 p-7 space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-4">
                <span className="font-sans font-bold text-[24px] text-white">
                  Inspector
                </span>
                <div className="flex items-center gap-4 font-mono text-[15px]">
                  <span className="text-zinc-500">Memory 2</span>
                  <span className="text-zinc-500">Tasks 2</span>
                  <span className="text-white border-b-2 border-neon-blue pb-1 font-bold">
                    Approvals 1
                  </span>
                  <span className="text-zinc-500">Evidence 11</span>
                </div>
              </div>
              <span className="font-mono text-[14px] text-zinc-400">
                Permission Policy (Tiers 0, 1, 2)
              </span>
            </div>

            {/* Fail-Closed Approval Modal */}
            <div
              className={`rounded-3xl p-7 border ${
                isApproved
                  ? "bg-sky-500/10 border-sky-400 shadow-[0_0_48px_rgba(0,212,255,0.28)]"
                  : "bg-zinc-950 border-amber-400/55 shadow-[0_0_48px_rgba(245,158,11,0.18)]"
              }`}
              style={{
                opacity: Math.min(1, modalSpring * 1.4),
                transform: `scale(${interpolate(modalSpring, [0, 1], [0.9, 1])})`,
              }}
            >
              {/* Status Banner */}
              <div className="flex items-center justify-between gap-4 mb-6">
                <div className="flex items-center gap-3">
                  <span
                    className={`w-3.5 h-3.5 rounded-full ${
                      isApproved
                        ? "bg-neon-blue shadow-[0_0_16px_#00D4FF]"
                        : "bg-amber-400 shadow-[0_0_16px_#F59E0B]"
                    }`}
                  />
                  <span className="font-mono text-[15px] font-bold tracking-[0.14em] uppercase text-white">
                    {isApproved
                      ? "GATE STATUS: APPROVED BY OPERATOR"
                      : "GATE STATUS: PENDING OPERATOR SIGN-OFF"}
                  </span>
                </div>
                <span className="px-3 py-1 rounded-full bg-white/5 border border-white/15 font-mono text-[13px] text-zinc-300">
                  TIER 2 · FAIL-CLOSED
                </span>
              </div>

              {/* Tool Request Payload */}
              <div className="rounded-2xl bg-black/85 border border-white/12 p-5 mb-6 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[22px] font-bold text-white">
                    workspace.write_config_patch
                  </span>
                  <span className="font-mono text-[13px] text-sky-300">
                    REQ #APR-2091
                  </span>
                </div>
                <p className="font-sans text-[18px] text-zinc-400">
                  Execution paused automatically until explicit operator sign-off.
                </p>
                <div className="rounded-xl bg-zinc-950 border border-white/10 p-4 font-mono text-[15px] text-zinc-300 leading-relaxed">
                  {`{ "target": "auth/policy.json", "mode": "audit_append", "requireGate": true }`}
                </div>
              </div>

              {/* Action Row (Reject / Approve) */}
              <div className="flex items-center justify-between gap-4 pt-2">
                <div className="font-mono text-[14px] text-zinc-400">
                  {isApproved
                    ? "Logged to append-only audit trail · sha256:9f4c...e21a"
                    : "Awaiting human decision..."}
                </div>

                <div className="relative flex items-center gap-3">
                  <div className="px-6 py-3 rounded-full border border-white/20 bg-zinc-900 font-sans font-semibold text-[18px] text-zinc-300">
                    Reject
                  </div>

                  {/* Approve Button + Animated Cursor + Ripple */}
                  <div className="relative">
                    {frame >= 86 && frame <= 116 && (
                      <div
                        className="absolute inset-0 rounded-full border-2 border-neon-blue pointer-events-none"
                        style={{
                          opacity: rippleOpacity,
                          transform: `scale(${rippleScale})`,
                        }}
                      />
                    )}
                    <div
                      className={`px-7 py-3 rounded-full font-sans font-bold text-[18px] flex items-center gap-2 ${
                        isApproved
                          ? "bg-neon-blue text-black shadow-[0_0_28px_rgba(0,212,255,0.65)]"
                          : "bg-white text-black"
                      }`}
                      style={{
                        transform: `scale(${
                          isClicked
                            ? 0.92
                            : isApproved
                            ? interpolate(approveSpring, [0, 1], [1.08, 1])
                            : 1
                        })`,
                      }}
                    >
                      {isApproved ? "✓ Approved" : "Approve"}
                    </div>

                    {/* Pointer Cursor */}
                    {frame >= 44 && frame <= 98 && (
                      <div
                        className="absolute -bottom-6 -right-4 pointer-events-none z-20"
                        style={{
                          opacity: interpolate(frame, [90, 98], [1, 0], {
                            extrapolateLeft: "clamp",
                            extrapolateRight: "clamp",
                          }),
                          transform: `translate3d(${cursorX}px, ${cursorY}px, 0) scale(${
                            isClicked ? 0.85 : 1
                          })`,
                        }}
                      >
                        <svg
                          width="34"
                          height="34"
                          viewBox="0 0 24 24"
                          fill="#FFFFFF"
                          stroke="#000000"
                          strokeWidth="1.5"
                        >
                          <path d="M5 3l14 9-6 1.5L10 20z" />
                        </svg>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </CameraRig>
    </div>
  );
};
