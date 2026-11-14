export const BRAND = {
  colors: {
    bg: "#0A0A0C",
    surface: "#121216",
    surfaceBorder: "rgba(255, 255, 255, 0.14)",
    surfaceBorderHover: "rgba(255, 255, 255, 0.28)",
    accentAmber: "#FF5500",
    accentAmberGlow: "rgba(255, 85, 0, 0.45)",
    titaniumPrimary: "#EDEDF0",
    titaniumSecondary: "#A0A0A8",
    titaniumDark: "#2A2A2E",
    titaniumShadow: "#141418",
    textWhite: "#FFFFFF",
    textMuted: "#8E8E93",
    gridLine: "rgba(255, 255, 255, 0.03)",
  },
  fonts: {
    display: '"Bricolage Grotesque", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    mono: '"IBM Plex Mono", "SF Mono", "Consolas", monospace',
  },
  easings: {
    hydraulicSnap: [0.16, 1.0, 0.3, 1.0] as const,
    heavyMass: [0.22, 1.0, 0.36, 1.0] as const,
    typographicExpand: [0.25, 1.0, 0.5, 1.0] as const,
    smoothDrift: [0.4, 0.0, 0.2, 1.0] as const,
  },
};
