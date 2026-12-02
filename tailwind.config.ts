import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "1rem",
      screens: { "2xl": "1200px" },
    },
    extend: {
      fontFamily: {
        sans: ["Poppins", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        // SYNTRIX brand palette
        brand: {
          green: "#10B981",
          mid: "#059669",
          dark: "#064E3B",
          light: "#ECFDF5",
          slate: "#F6FDF9",
        },
        /*
         * Green-and-white-only design system.
         * Every neutral and status scale is remapped to the green family so
         * the entire interface renders in brand green and white — no grey,
         * blue, amber or red anywhere.
         */
        slate: {
          50: "#F6FDF9",
          100: "#ECFDF5",
          200: "#D5F3E5",
          300: "#B0E7CE",
          400: "#7CD9B2",
          500: "#3FBF8F",
          600: "#2F6B57",
          700: "#1B5E4A",
          800: "#0F5140",
          900: "#064E3B",
        },
        gray: {
          50: "#F6FDF9",
          100: "#ECFDF5",
          200: "#D5F3E5",
          300: "#B0E7CE",
          400: "#7CD9B2",
          500: "#3FBF8F",
          600: "#2F6B57",
          700: "#1B5E4A",
          800: "#0F5140",
          900: "#064E3B",
        },
        red: {
          50: "#ECFDF5",
          100: "#D5F3E5",
          200: "#B0E7CE",
          300: "#7CD9B2",
          400: "#3FBF8F",
          500: "#1B7A5D",
          600: "#0F5140",
          700: "#0B3E31",
          800: "#072D24",
          900: "#04211B",
        },
        amber: {
          50: "#F0FBF6",
          100: "#D9F5E8",
          200: "#B5EAD3",
          300: "#83D9B8",
          400: "#4CC297",
          500: "#1FA97A",
          600: "#178A63",
          700: "#12714F",
          800: "#0E5C42",
          900: "#064E3B",
        },
        sky: {
          50: "#ECFDF5",
          100: "#D2F4E6",
          200: "#AEE9D1",
          300: "#7FD8B5",
          400: "#4AC296",
          500: "#22A97C",
          600: "#178A63",
          700: "#12714F",
          800: "#0E5C42",
          900: "#064E3B",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "fade-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.3s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
