import React from "react";
import { interpolate, useCurrentFrame, Easing } from "remotion";
import { BRAND } from "../config/brand";

interface KineticTypographyProps {
  text: string;
  startFrame?: number;
  duration?: number;
  fontSize?: number;
  fontWeight?: number | string;
  color?: string;
  subtitle?: string;
  subtitleStartOffset?: number;
  showAmberAccent?: boolean;
  align?: "center" | "left" | "right";
  initialTracking?: number; // in em
  finalTracking?: number; // in em
  direction?: "up" | "right" | "horizontal-split";
  className?: string;
}

export const KineticTypography: React.FC<KineticTypographyProps> = ({
  text,
  startFrame = 0,
  duration = 40,
  fontSize = 80,
  fontWeight = 800,
  color = BRAND.colors.textWhite,
  subtitle,
  subtitleStartOffset = 18,
  showAmberAccent = false,
  align = "center",
  initialTracking = -0.04,
  finalTracking = 0.02,
  direction = "up",
  className = "",
}) => {
  const frame = useCurrentFrame();

  const progress = interpolate(frame, [startFrame, startFrame + duration], [0, 1], {
    easing: Easing.bezier(0.16, 1.0, 0.3, 1.0),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const tracking = interpolate(
    frame,
    [startFrame, startFrame + duration * 1.2],
    [initialTracking, finalTracking],
    {
      easing: Easing.bezier(0.25, 1.0, 0.5, 1.0),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }
  );

  const opacity = interpolate(
    frame,
    [startFrame, startFrame + duration * 0.4],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  // Mask reveal logic
  let translateY = 0;
  let translateX = 0;
  let clipPath = "inset(0 0 0 0)";

  if (direction === "up") {
    translateY = (1 - progress) * 60;
    clipPath = `inset(${(1 - progress) * 100}% 0 0 0)`;
  } else if (direction === "right") {
    translateX = (1 - progress) * -80;
    clipPath = `inset(0 ${(1 - progress) * 100}% 0 0)`;
  } else if (direction === "horizontal-split") {
    clipPath = `inset(0 ${(1 - progress) * 50}% 0 ${(1 - progress) * 50}%)`;
  }

  // Subtitle interpolation
  const subStart = startFrame + subtitleStartOffset;
  const subProgress = interpolate(frame, [subStart, subStart + 30], [0, 1], {
    easing: Easing.bezier(0.16, 1.0, 0.3, 1.0),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const subOpacity = interpolate(frame, [subStart, subStart + 20], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const subTracking = interpolate(frame, [subStart, subStart + 35], [0.15, 0.38], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      className={`flex flex-col ${
        align === "center"
          ? "items-center text-center"
          : align === "left"
          ? "items-start text-left"
          : "items-end text-right"
      } ${className}`}
    >
      {/* Primary Kinetic Headline */}
      <div
        className="relative overflow-visible"
        style={{
          opacity,
          transform: `translate(${translateX}px, ${translateY}px)`,
          clipPath,
        }}
      >
        <span
          className="inline-flex items-center uppercase leading-none select-none"
          style={{
            fontFamily: BRAND.fonts.display,
            fontSize,
            fontWeight,
            color,
            letterSpacing: `${tracking}em`,
            textShadow: "0 10px 40px rgba(0, 0, 0, 0.8)",
          }}
        >
          {text}
          {showAmberAccent && (
            <span
              className="inline-block ml-3 w-[0.14em] h-[0.14em] rounded-none bg-[#FF5500]"
              style={{
                boxShadow: "0 0 16px #FF5500",
                transform: "translateY(-0.1em)",
              }}
            />
          )}
        </span>
      </div>

      {/* Subtitle / Telemetry Line */}
      {subtitle && (
        <div
          className="mt-5 select-none"
          style={{
            opacity: subOpacity,
            transform: `translateY(${(1 - subProgress) * 20}px)`,
          }}
        >
          <span
            className="text-[14px] font-semibold uppercase text-[#8E8E93]"
            style={{
              fontFamily: BRAND.fonts.mono,
              letterSpacing: `${subTracking}em`,
            }}
          >
            {subtitle}
          </span>
        </div>
      )}
    </div>
  );
};
