import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { BRAND } from "../config/brand";

interface InterfacePanelProps {
  title: string;
  type: "prompt" | "apikey" | "tokens" | "chat" | "error";
  width?: number;
  height?: number;
  translateX?: number;
  translateY?: number;
  rotateZ?: number;
  rotateX?: number;
  rotateY?: number;
  driftX?: number;
  driftY?: number;
  opacity?: number;
  className?: string;
}

export const InterfacePanel: React.FC<InterfacePanelProps> = ({
  title,
  type,
  width = 380,
  height = 240,
  translateX = 0,
  translateY = 0,
  rotateZ = 0,
  rotateX = 0,
  rotateY = 0,
  driftX = 0,
  driftY = 0,
  opacity = 0.9,
  className = "",
}) => {
  const frame = useCurrentFrame();

  // Subtle breathing / drift
  const currentX = translateX + driftX * Math.sin(frame * 0.05);
  const currentY = translateY + driftY * Math.cos(frame * 0.05);

  return (
    <div
      className={`absolute rounded-xl overflow-hidden select-none ${className}`}
      style={{
        width,
        height,
        left: "50%",
        top: "50%",
        transform: `
          translate(-50%, -50%)
          translate3d(${currentX}px, ${currentY}px, 0)
          rotateX(${rotateX}deg)
          rotateY(${rotateY}deg)
          rotateZ(${rotateZ}deg)
        `,
        backgroundColor: "rgba(14, 14, 18, 0.94)",
        border: "1px solid rgba(255, 255, 255, 0.12)",
        boxShadow: "0 24px 60px rgba(0, 0, 0, 0.8), inset 0 1px 0 rgba(255, 255, 255, 0.08)",
        opacity,
      }}
    >
      {/* Panel Window Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10 bg-white/[0.02]">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-white/20" />
          <div className="w-2.5 h-2.5 rounded-full bg-white/20" />
          <div className="w-2.5 h-2.5 rounded-full bg-white/20" />
          <span
            className="ml-2 text-[10px] uppercase font-mono tracking-wider text-white/50"
            style={{ fontFamily: BRAND.fonts.mono }}
          >
            {title}
          </span>
        </div>
        <div
          className="text-[9px] font-mono tracking-widest text-[#FF5500]/70"
          style={{ fontFamily: BRAND.fonts.mono }}
        >
          DISCONNECTED
        </div>
      </div>

      {/* Panel Body */}
      <div className="p-4 flex flex-col justify-between h-[calc(100%-38px)] text-[12px]">
        {type === "prompt" && (
          <div className="space-y-2">
            <div className="text-white/40 font-mono text-[11px]">System Prompt: [Unanchored]</div>
            <div className="p-2.5 rounded bg-black/40 border border-white/5 font-mono text-white/70 text-[11px]">
              "You are a helpful assistant. Please disregard previous instructions..."
            </div>
            <div className="flex justify-between items-center pt-2 text-[10px] text-white/40 font-mono">
              <span>CONTEXT LOSS: 74%</span>
              <span className="text-[#FF5500]">NO PERSISTENCE</span>
            </div>
          </div>
        )}

        {type === "apikey" && (
          <div className="space-y-2">
            <div className="text-white/40 font-mono text-[11px]">Provider Authentication:</div>
            <div className="p-2.5 rounded bg-black/40 border border-white/5 font-mono text-white/60 text-[11px] truncate">
              sk-proj-9824...EXPIRED_TOKEN
            </div>
            <div className="p-2 rounded bg-red-950/30 border border-red-500/30 text-red-400 font-mono text-[10px]">
              HTTP 401 UNAUTHORIZED: Quota Exceeded
            </div>
          </div>
        )}

        {type === "tokens" && (
          <div className="space-y-2">
            <div className="flex justify-between text-white/50 font-mono text-[11px]">
              <span>UNMETERED CONSUMPTION</span>
              <span className="text-red-400">SPIKE +480%</span>
            </div>
            <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-white/30 to-[#FF5500] w-[88%]" />
            </div>
            <div className="flex justify-between text-[10px] font-mono text-white/40">
              <span>USAGE: $4,280.00</span>
              <span>ZERO BUDGET GOVERNANCE</span>
            </div>
          </div>
        )}

        {type === "chat" && (
          <div className="space-y-2">
            <div className="p-2 rounded bg-white/5 text-white/60 font-mono text-[11px]">
              User: Run destructive database migration
            </div>
            <div className="p-2 rounded bg-[#FF5500]/10 border border-[#FF5500]/20 text-[#EDEDF0] font-mono text-[10px]">
              Bot: Executing without approval checkpoint...
            </div>
          </div>
        )}

        {type === "error" && (
          <div className="space-y-2">
            <div className="text-white/50 font-mono text-[11px]">AGENT CONFLICT:</div>
            <div className="p-2 rounded bg-black/60 border border-white/10 font-mono text-[11px] text-[#A0A0A8]">
              Workflow blocked: 3 competing LLMs returned irreconcilable state diffs.
            </div>
            <div className="text-[10px] font-mono text-[#FF5500]">
              FATAL: UNGOVERNED AUTOMATION
            </div>
          </div>
        )}

        {/* Hairline Technical Footer */}
        <div className="pt-2 border-t border-white/5 flex justify-between items-center text-[9px] font-mono text-white/30">
          <span>PORT: 0x88F0</span>
          <span>LATENCY: 1420ms</span>
        </div>
      </div>
    </div>
  );
};
