import React from "react";
import { interpolate, useCurrentFrame, Easing } from "remotion";
import { BRAND } from "../config/brand";

interface TitaniumPrismProps {
  size?: number;
  animateAssembly?: boolean;
  assemblyStartFrame?: number;
  assemblyDuration?: number;
  showLaserGlint?: boolean;
  glintStartFrame?: number;
  showDimensions?: boolean;
  className?: string;
}

export const TitaniumPrism: React.FC<TitaniumPrismProps> = ({
  size = 240,
  animateAssembly = true,
  assemblyStartFrame = 0,
  assemblyDuration = 45,
  showLaserGlint = true,
  glintStartFrame = 40,
  showDimensions = true,
  className = "",
}) => {
  const frame = useCurrentFrame();

  // Segment 1: Vertical Spine Pillar (descends from Y = -60)
  const spineY = animateAssembly
    ? interpolate(
        frame,
        [assemblyStartFrame, assemblyStartFrame + assemblyDuration * 0.7],
        [-60, 0],
        {
          easing: Easing.bezier(0.22, 1.0, 0.36, 1.0),
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        }
      )
    : 0;

  const spineOpacity = animateAssembly
    ? interpolate(
        frame,
        [assemblyStartFrame, assemblyStartFrame + assemblyDuration * 0.4],
        [0, 1],
        { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
      )
    : 1;

  // Segment 2: Upper Diagonal Shear Prism (slides from +45, -45)
  const upperOffset = animateAssembly
    ? interpolate(
        frame,
        [assemblyStartFrame + 5, assemblyStartFrame + assemblyDuration * 0.85],
        [50, 0],
        {
          easing: Easing.bezier(0.22, 1.0, 0.36, 1.0),
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        }
      )
    : 0;

  const upperOpacity = animateAssembly
    ? interpolate(
        frame,
        [assemblyStartFrame + 5, assemblyStartFrame + assemblyDuration * 0.45],
        [0, 1],
        { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
      )
    : 1;

  // Segment 3: Lower Diagonal Shear Prism (slides from +45, +45)
  const lowerOffset = animateAssembly
    ? interpolate(
        frame,
        [assemblyStartFrame + 10, assemblyStartFrame + assemblyDuration],
        [50, 0],
        {
          easing: Easing.bezier(0.22, 1.0, 0.36, 1.0),
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        }
      )
    : 0;

  const lowerOpacity = animateAssembly
    ? interpolate(
        frame,
        [assemblyStartFrame + 10, assemblyStartFrame + assemblyDuration * 0.5],
        [0, 1],
        { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
      )
    : 1;

  // Chamfer Amber Light Ignition & Glint
  const chamferGlow = showLaserGlint
    ? interpolate(
        frame,
        [glintStartFrame, glintStartFrame + 15, glintStartFrame + 35],
        [0, 1, 0.75],
        {
          easing: Easing.bezier(0.16, 1.0, 0.3, 1.0),
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        }
      )
    : 0.75;

  // Specular light sweep across titanium surface
  const specularSweepX = interpolate(
    frame,
    [glintStartFrame, glintStartFrame + 30],
    [30, 200],
    {
      easing: Easing.linear,
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }
  );

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 220 220"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible block"
      >
        <defs>
          {/* Titanium Light Face Gradient */}
          <linearGradient
            id="monolith_face_titanium"
            x1="40"
            y1="20"
            x2="180"
            y2="200"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#FFFFFF" stopOpacity="0.98" />
            <stop offset="0.65" stopColor="#EDEDF0" stopOpacity="0.88" />
            <stop offset="1" stopColor="#B4B4BC" stopOpacity="0.8" />
          </linearGradient>

          {/* Charcoal Dark Bevel Gradient */}
          <linearGradient
            id="monolith_face_bevel"
            x1="20"
            y1="20"
            x2="160"
            y2="180"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#48484E" />
            <stop offset="1" stopColor="#18181C" />
          </linearGradient>

          {/* Dynamic Chamfer Specular */}
          <linearGradient
            id="chamfer_glint"
            x1={specularSweepX - 30}
            y1="30"
            x2={specularSweepX + 30}
            y2="190"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#FF5500" stopOpacity="0.9" />
            <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="1" />
            <stop offset="1" stopColor="#EDEDF0" stopOpacity="0.4" />
          </linearGradient>

          {/* Drop Shadow Filter */}
          <filter id="titanium_shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow
              dx="0"
              dy="16"
              stdDeviation="20"
              floodColor="#000000"
              floodOpacity="0.85"
            />
          </filter>
        </defs>

        <g filter="url(#titanium_shadow)">
          {/* Segment 1: Vertical Spine Pillar */}
          <g
            style={{
              transform: `translateY(${spineY}px)`,
              opacity: spineOpacity,
              transition: "none",
            }}
          >
            <polygon
              points="50,30 85,30 85,190 50,190"
              fill="url(#monolith_face_titanium)"
            />
            {/* Knife-Edge Milled Bevel Highlight */}
            <polygon points="50,30 54,34 54,186 50,190" fill="#FFFFFF" opacity="0.9" />
            {/* Dark Right Chamfer */}
            <line x1="85" y1="30" x2="85" y2="190" stroke="#18181C" strokeWidth="1" />
          </g>

          {/* Segment 2: Upper Diagonal Shear Prism */}
          <g
            style={{
              transform: `translate(${upperOffset}px, ${-upperOffset}px)`,
              opacity: upperOpacity,
              transition: "none",
            }}
          >
            <polygon
              points="98,110 148,30 182,30 126,110"
              fill="url(#monolith_face_bevel)"
            />
            {/* Milled Top Highlight */}
            <line
              x1="148"
              y1="30"
              x2="182"
              y2="30"
              stroke="#FFFFFF"
              strokeWidth="2"
              opacity="0.8"
            />
          </g>

          {/* Segment 3: Lower Diagonal Shear Prism */}
          <g
            style={{
              transform: `translate(${lowerOffset}px, ${lowerOffset}px)`,
              opacity: lowerOpacity,
              transition: "none",
            }}
          >
            <polygon
              points="98,110 126,110 178,190 144,190"
              fill="url(#monolith_face_titanium)"
            />
            {/* Knife-Edge Lower Highlight */}
            <line
              x1="144"
              y1="190"
              x2="178"
              y2="190"
              stroke="#FFFFFF"
              strokeWidth="2"
              opacity="0.9"
            />
          </g>

          {/* Precision Laser-Cut Chamfer Junction Line & Registration Dot */}
          <g opacity={chamferGlow}>
            <line
              x1="98"
              y1="110"
              x2="126"
              y2="110"
              stroke="#FF5500"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <circle
              cx="126"
              cy="110"
              r="3.5"
              fill="#FF5500"
              style={{
                filter: "drop-shadow(0 0 6px #FF5500)",
              }}
            />
          </g>
        </g>

        {/* Architectural Dimension Annotations */}
        {showDimensions && (
          <g opacity="0.35">
            <line
              x1="38"
              y1="30"
              x2="38"
              y2="190"
              stroke="#EDEDF0"
              strokeWidth="1"
              strokeDasharray="3,3"
            />
            <line x1="33" y1="30" x2="43" y2="30" stroke="#EDEDF0" strokeWidth="1" />
            <line x1="33" y1="190" x2="43" y2="190" stroke="#EDEDF0" strokeWidth="1" />
          </g>
        )}
      </svg>
    </div>
  );
};
