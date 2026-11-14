import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { BRAND } from "../config/brand";

interface TechnicalGridProps {
  opacity?: number;
  fadeInDuration?: number;
  showCrosshairs?: boolean;
  showTelemetry?: boolean;
  specCode?: string;
}

export const TechnicalGrid: React.FC<TechnicalGridProps> = ({
  opacity = 0.22,
  fadeInDuration = 30,
  showCrosshairs = true,
  showTelemetry = true,
  specCode = "SPEC 007.1 // CORE ARCHITECTURE",
}) => {
  const frame = useCurrentFrame();

  const currentOpacity = interpolate(frame, [0, fadeInDuration], [0, opacity], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      className="absolute inset-0 pointer-events-none select-none overflow-hidden"
      style={{ opacity: currentOpacity }}
    >
      {/* 80px Architectural Grid */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `
            linear-gradient(to right, ${BRAND.colors.gridLine} 1px, transparent 1px),
            linear-gradient(to bottom, ${BRAND.colors.gridLine} 1px, transparent 1px)
          `,
          backgroundSize: "80px 80px",
        }}
      />

      {/* Subtle Center Radial Warm Glow */}
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[1100px] h-[1100px] rounded-full pointer-events-none"
        style={{
          background: `radial-gradient(circle, rgba(255, 85, 0, 0.035) 0%, rgba(10, 10, 12, 0) 70%)`,
        }}
      />

      {/* 4 Precision Corner Crosshairs */}
      {showCrosshairs && (
        <>
          <div className="absolute top-[40px] left-[40px] w-[16px] h-[16px]">
            <div className="absolute top-[7px] left-0 w-[16px] h-[1px] bg-white/40" />
            <div className="absolute top-0 left-[7px] w-[1px] h-[16px] bg-white/40" />
          </div>
          <div className="absolute top-[40px] right-[40px] w-[16px] h-[16px]">
            <div className="absolute top-[7px] left-0 w-[16px] h-[1px] bg-white/40" />
            <div className="absolute top-0 left-[7px] w-[1px] h-[16px] bg-white/40" />
          </div>
          <div className="absolute bottom-[40px] left-[40px] w-[16px] h-[16px]">
            <div className="absolute top-[7px] left-0 w-[16px] h-[1px] bg-white/40" />
            <div className="absolute top-0 left-[7px] w-[1px] h-[16px] bg-white/40" />
          </div>
          <div className="absolute bottom-[40px] right-[40px] w-[16px] h-[16px]">
            <div className="absolute top-[7px] left-0 w-[16px] h-[1px] bg-white/40" />
            <div className="absolute top-0 left-[7px] w-[1px] h-[16px] bg-white/40" />
          </div>
        </>
      )}

      {/* Top Swiss Telemetry Header */}
      {showTelemetry && (
        <>
          <div
            className="absolute top-[52px] left-[80px] right-[80px] flex justify-between items-center pb-[14px] border-b border-white/10 text-[11px] uppercase tracking-[0.22em] text-[#8E8E93]"
            style={{ fontFamily: BRAND.fonts.mono }}
          >
            <div>KODA DEV // {specCode}</div>
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF5500]" />
              <span>SYSTEM: GOVERNED</span>
            </div>
            <div>STATUS: [LOCK_0x7F2]</div>
          </div>

          {/* Bottom Swiss Telemetry Footer */}
          <div
            className="absolute bottom-[52px] left-[80px] right-[80px] flex justify-between items-center pt-[14px] border-t border-white/10 text-[11px] uppercase tracking-[0.20em] text-[#636366]"
            style={{ fontFamily: BRAND.fonts.mono }}
          >
            <div>SWISS PRECISION // DAMPED HYDRAULIC EASING</div>
            <div>KODADEV.IN</div>
            <div>CAMPAIGN // 007</div>
          </div>
        </>
      )}
    </div>
  );
};
