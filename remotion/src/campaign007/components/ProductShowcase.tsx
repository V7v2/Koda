import React from "react";
import { interpolate, useCurrentFrame, staticFile, Img, Easing } from "remotion";
import { BRAND } from "../config/brand";

interface ProductShowcaseProps {
  screenshotName: string;
  badgeText: string;
  featureTitle: string;
  featureSubtitle: string;
  cameraTiltX?: number;
  cameraTiltY?: number;
  scaleStart?: number;
  scaleEnd?: number;
  highlightCoordinates?: { x: number; y: number; width: number; height: number; label: string };
  enterFrame?: number;
  duration?: number;
  className?: string;
}

export const ProductShowcase: React.FC<ProductShowcaseProps> = ({
  screenshotName,
  badgeText,
  featureTitle,
  featureSubtitle,
  cameraTiltX = 2.5,
  cameraTiltY = -2,
  scaleStart = 0.94,
  scaleEnd = 1.03,
  highlightCoordinates,
  enterFrame = 0,
  duration = 100,
  className = "",
}) => {
  const frame = useCurrentFrame();

  const progress = interpolate(frame, [enterFrame, enterFrame + duration], [0, 1], {
    easing: Easing.bezier(0.16, 1.0, 0.3, 1.0),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const scale = interpolate(progress, [0, 1], [scaleStart, scaleEnd]);

  // Subtle continuous camera drift
  const currentTiltX = cameraTiltX * (1 - progress * 0.4);
  const currentTiltY = cameraTiltY * (1 - progress * 0.5);

  const opacity = interpolate(
    frame,
    [enterFrame, enterFrame + 18, enterFrame + duration - 15, enterFrame + duration],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const clipProgress = interpolate(
    frame,
    [enterFrame, enterFrame + 28],
    [100, 0],
    {
      easing: Easing.bezier(0.16, 1.0, 0.3, 1.0),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }
  );

  return (
    <div
      className={`absolute inset-0 flex items-center justify-center select-none overflow-hidden ${className}`}
      style={{
        opacity,
        perspective: 1400,
      }}
    >
      {/* 3D Window Container */}
      <div
        className="relative w-[1380px] h-[820px] rounded-2xl overflow-hidden"
        style={{
          transform: `
            scale(${scale})
            rotateX(${currentTiltX}deg)
            rotateY(${currentTiltY}deg)
          `,
          transformStyle: "preserve-3d",
          boxShadow: `
            0 40px 100px -20px rgba(0, 0, 0, 0.95),
            0 0 0 1px rgba(255, 255, 255, 0.18),
            inset 0 1px 0 rgba(255, 255, 255, 0.15)
          `,
          backgroundColor: "#0A0A0E",
          clipPath: `inset(${clipProgress}% 0 0 0 round 16px)`,
        }}
      >
        {/* Sleek Titanium Browser Window Topbar */}
        <div className="h-[44px] px-5 flex items-center justify-between bg-[#121216] border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-3 h-3 rounded-full bg-[#2A2A2E] border border-white/10" />
            <div className="w-3 h-3 rounded-full bg-[#2A2A2E] border border-white/10" />
            <div className="w-3 h-3 rounded-full bg-[#2A2A2E] border border-white/10" />
            <div
              className="ml-4 px-3 py-1 rounded-md bg-black/50 border border-white/10 text-[11px] text-[#A0A0A8] font-mono flex items-center gap-2"
              style={{ fontFamily: BRAND.fonts.mono }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF5500]" />
              <span>kodadev.in/app.html</span>
            </div>
          </div>

          <div
            className="text-[11px] uppercase tracking-widest text-white/50 font-mono"
            style={{ fontFamily: BRAND.fonts.mono }}
          >
            {badgeText}
          </div>
        </div>

        {/* Screenshot Viewport Container */}
        <div className="relative w-full h-[calc(100%-44px)] overflow-hidden bg-black">
          <Img
            src={staticFile(`assets/campaign007/screenshots/${screenshotName}`)}
            className="w-full h-full object-cover object-top block"
            alt={featureTitle}
          />

          {/* Precision Animated UI Highlight (if coordinates provided) */}
          {highlightCoordinates && (
            <div
              className="absolute pointer-events-none transition-none"
              style={{
                left: `${highlightCoordinates.x}%`,
                top: `${highlightCoordinates.y}%`,
                width: `${highlightCoordinates.width}%`,
                height: `${highlightCoordinates.height}%`,
                border: "2px solid #FF5500",
                boxShadow: "0 0 24px rgba(255, 85, 0, 0.65), inset 0 0 12px rgba(255, 85, 0, 0.25)",
                borderRadius: "8px",
              }}
            >
              {/* Highlight Label Pill */}
              <div
                className="absolute -top-7 left-0 px-2.5 py-0.5 rounded bg-[#FF5500] text-black font-mono font-bold text-[10px] tracking-wider uppercase whitespace-nowrap"
                style={{ fontFamily: BRAND.fonts.mono }}
              >
                {highlightCoordinates.label}
              </div>
            </div>
          )}

          {/* Ambient Lighting Gradients over Screenshot */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: `
                radial-gradient(circle at 10% 20%, rgba(255, 255, 255, 0.04) 0%, transparent 50%),
                radial-gradient(circle at 90% 80%, rgba(255, 85, 0, 0.04) 0%, transparent 60%)
              `,
            }}
          />
        </div>
      </div>

      {/* Floating Lower Subtitle Card */}
      <div
        className="absolute bottom-[65px] left-[120px] max-w-[680px] pointer-events-none select-none"
        style={{
          opacity: interpolate(frame, [enterFrame + 15, enterFrame + 30], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          transform: `translateY(${interpolate(
            frame,
            [enterFrame + 15, enterFrame + 30],
            [15, 0],
            { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
          )}px)`,
        }}
      >
        <div
          className="text-[12px] font-mono tracking-[0.25em] text-[#FF5500] uppercase mb-1"
          style={{ fontFamily: BRAND.fonts.mono }}
        >
          {badgeText}
        </div>
        <div
          className="text-[28px] font-extrabold text-white tracking-tight uppercase leading-tight"
          style={{ fontFamily: BRAND.fonts.display }}
        >
          {featureTitle}
        </div>
        <div className="text-[14px] text-[#A0A0A8] font-mono tracking-wide mt-1">
          {featureSubtitle}
        </div>
      </div>
    </div>
  );
};
