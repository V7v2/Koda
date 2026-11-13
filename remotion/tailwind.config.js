/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Bricolage Grotesque"', "system-ui", "-apple-system", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        koda: {
          black: "#000000",
          obsidian: "#0A0A0A",
          surface: "#12141C",
          well: "#0C0D13",
          ink: "#E7E9EE",
          muted: "#8B929E",
          line: "rgba(255, 255, 255, 0.16)",
        },
        neon: {
          blue: "#00D4FF",
          electric: "#2563EB",
          cyan: "#38BDF8",
          amber: "#F59E0B",
        },
      },
    },
  },
  plugins: [],
};
