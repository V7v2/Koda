import React from "react";

interface KodaLogoProps {
  size?: number;
  withWordmark?: boolean;
  wordmarkText?: string;
  glowIntensity?: number;
  className?: string;
}

/**
 * Canonical Koda squircle logo matching web/dist/icon.svg geometry.
 */
export const KodaLogo: React.FC<KodaLogoProps> = ({
  size = 84,
  withWordmark = false,
  wordmarkText = "koda",
  glowIntensity = 0.45,
  className = "",
}) => {
  return (
    <div className={`inline-flex items-center gap-4 ${className}`}>
      <div
        className="relative flex items-center justify-center rounded-[25%]"
        style={{
          width: size,
          height: size,
          boxShadow:
            glowIntensity > 0
              ? `0 0 ${Math.round(40 * glowIntensity)}px rgba(0, 212, 255, ${0.42 * glowIntensity})`
              : undefined,
        }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 512 512"
          width={size}
          height={size}
          className="block"
        >
          <rect width="512" height="512" rx="128" fill="#000000" />
          <rect
            x="16"
            y="16"
            width="480"
            height="480"
            rx="112"
            fill="none"
            stroke="#ffffff"
            strokeWidth="8"
            strokeOpacity="0.3"
          />
          <path
            d="M160 120 v272 M160 256 l192 -136 M208 224 l144 168"
            stroke="#ffffff"
            strokeWidth="48"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
      </div>
      {withWordmark && (
        <span
          className="font-sans font-extrabold tracking-[-0.035em] text-white"
          style={{ fontSize: Math.round(size * 0.62), lineHeight: 1 }}
        >
          {wordmarkText}
        </span>
      )}
    </div>
  );
};
