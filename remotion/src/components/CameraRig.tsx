import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

interface CameraRigProps {
  children: React.ReactNode;
  startScale?: number;
  endScale?: number;
  driftScale?: number;
  tiltX?: number;
  tiltY?: number;
  enterFrames?: number;
  exitStartFrame?: number;
  exitDuration?: number;
  className?: string;
}

/**
 * Reusable 3D camera rig applying Remotion spring physics and ease-out zoom/tilt.
 */
export const CameraRig: React.FC<CameraRigProps> = ({
  children,
  startScale = 1.12,
  endScale = 1,
  driftScale = 0.025,
  tiltX = 4,
  tiltY = -3,
  enterFrames = 24,
  exitStartFrame,
  exitDuration = 12,
  className = "",
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const enterSpring = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 120, mass: 0.9 },
  });

  const easeZoom = interpolate(frame, [0, enterFrames], [startScale, endScale], {
    easing: Easing.out(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const continuousDrift = interpolate(
    frame,
    [0, durationInFrames],
    [0, driftScale],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const rotateX = interpolate(enterSpring, [0, 1], [tiltX, 0]);
  const rotateY = interpolate(enterSpring, [0, 1], [tiltY, 0]);
  const translateY = interpolate(enterSpring, [0, 1], [36, 0]);

  let exitScaleOffset = 0;
  let exitOpacity = 1;
  if (typeof exitStartFrame === "number") {
    exitScaleOffset = interpolate(
      frame,
      [exitStartFrame, exitStartFrame + exitDuration],
      [0, -0.06],
      {
        easing: Easing.in(Easing.cubic),
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      }
    );
    exitOpacity = interpolate(
      frame,
      [exitStartFrame, exitStartFrame + exitDuration],
      [1, 0],
      {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      }
    );
  }

  const finalScale = easeZoom + continuousDrift + exitScaleOffset;

  return (
    <div
      className={`w-full h-full will-change-transform ${className}`}
      style={{
        opacity: exitOpacity,
        transform: `perspective(1400px) translate3d(0, ${translateY}px, 0) scale(${finalScale}) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`,
        transformOrigin: "center center",
      }}
    >
      {children}
    </div>
  );
};
