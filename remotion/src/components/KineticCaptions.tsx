import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export interface CaptionBeat {
  text: string;
  accent?: boolean;
  startFrame: number;
  endFrame: number;
}

interface KineticCaptionsProps {
  beats: CaptionBeat[];
  eyebrow?: string;
  position?: "top" | "bottom" | "center";
}

/**
 * Large, center-aligned animated captions synced to shot beats.
 */
export const KineticCaptions: React.FC<KineticCaptionsProps> = ({
  beats,
  eyebrow,
  position = "top",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const positionClass =
    position === "top"
      ? "top-[108px]"
      : position === "bottom"
      ? "bottom-[110px]"
      : "top-1/2 -translate-y-1/2";

  const activeBeat = beats.find(
    (b) => frame >= b.startFrame && frame <= b.endFrame
  );

  if (!activeBeat) {
    return null;
  }

  const localFrame = frame - activeBeat.startFrame;
  const remaining = activeBeat.endFrame - frame;

  const pop = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 210, mass: 0.7 },
  });

  const fadeOut = interpolate(remaining, [0, 7], [0, 1], {
    easing: Easing.out(Easing.quad),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const y = interpolate(pop, [0, 1], [34, 0]);
  const scale = interpolate(pop, [0, 1], [0.92, 1]);

  return (
    <div
      className={`absolute inset-x-0 px-10 flex flex-col items-center text-center pointer-events-none z-30 ${positionClass}`}
      style={{
        opacity: fadeOut * Math.min(1, pop * 1.4),
        transform: `translate3d(0, ${y}px, 0) scale(${scale})`,
      }}
    >
      {eyebrow && (
        <div className="mb-3 inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-sky-400/35 bg-sky-500/10 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-neon-blue shadow-[0_0_12px_#00D4FF]" />
          <span className="font-mono text-[18px] font-bold tracking-[0.16em] uppercase text-sky-300">
            {eyebrow}
          </span>
        </div>
      )}
      <h2
        className={`font-sans font-extrabold uppercase tracking-[-0.03em] leading-[0.98] ${
          activeBeat.accent
            ? "text-[66px] text-sky-300 drop-shadow-[0_0_28px_rgba(0,212,255,0.55)]"
            : "text-[66px] text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.95)]"
        }`}
      >
        {activeBeat.text}
      </h2>
    </div>
  );
};
