import type { Config } from "tailwindcss";

/**
 * SYNTRIX design system — a Kaggle-inspired interface built on a single
 * colour family: brand green on white.
 *
 * Rules enforced here:
 *  1. Green (#20BE70, the Kaggle green) is the only chromatic colour.
 *  2. Yellow, amber, blue, sky and every other hue are remapped onto the
 *     green ramp, so a stray `text-amber-500` can never render yellow or
 *     light blue anywhere in the product.
 *  3. Neutrals are a desaturated green-grey ramp — light enough to read as
 *     "white surface" and dark enough for legible body copy.
 */

const GREEN = {
  50: "#ECF9F1",
  100: "#D4F2E2",
  200: "#ACE5C6",
  300: "#79D4A6",
  400: "#45C088",
  500: "#20BE70",
  600: "#16A75F",
  700: "#108A4E",
  800: "#0D6C3F",
  900: "#0A5131",
};

const NEUTRAL = {
  50: "#F7FAF8",
  100: "#EEF3F0",
  200: "#E1E9E5",
  300: "#CBD8D2",
  400: "#9AABA3",
  500: "#6B7C74",
  600: "#4C5B54",
  700: "#3A4741",
  800: "#26312C",
  900: "#16201C",
};

/** Muted crimson — reserved for destructive actions and error copy only. */
const CRIMSON = {
  50: "#FEF3F2",
  100: "#FCE5E2",
  200: "#F8CAC4",
  300: "#F1A79D",
  400: "#E47C6F",
  500: "#D2483A",
  600: "#B73527",
  700: "#9A2A1E",
  800: "#7C2218",
  900: "#5E1912",
};

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: { DEFAULT: "1rem", sm: "1.5rem", lg: "2rem" },
      screens: { "2xl": "1280px" },
    },
    extend: {
      fontFamily: {
        sans: ["Inter", "Poppins", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["Inter", "Poppins", "ui-sans-serif", "system-ui", "sans-serif"],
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
        /* SYNTRIX brand ramp — the only chromatic colours in the product. */
        brand: {
          50: GREEN[50],
          100: GREEN[100],
          200: GREEN[200],
          300: GREEN[300],
          400: GREEN[400],
          500: GREEN[500],
          600: GREEN[600],
          700: GREEN[700],
          800: GREEN[800],
          900: GREEN[900],
          DEFAULT: GREEN[500],
          foreground: "#FFFFFF",
          tint: "#F2FBF6",
        },
        /* Neutral ramp used for text, borders and surfaces. */
        slate: NEUTRAL,
        gray: NEUTRAL,
        zinc: NEUTRAL,
        neutral: NEUTRAL,
        stone: NEUTRAL,
        /* Error ramp — destructive actions and validation copy only. */
        red: CRIMSON,
        rose: CRIMSON,
        /* Every remaining hue is folded onto the green ramp: the interface can
           never render yellow, amber, orange, light blue, sky, indigo,
           violet, purple, pink, teal or cyan. */
        emerald: GREEN,
        green: GREEN,
        lime: GREEN,
        teal: GREEN,
        cyan: GREEN,
        sky: GREEN,
        blue: GREEN,
        indigo: GREEN,
        violet: GREEN,
        purple: GREEN,
        pink: GREEN,
        amber: GREEN,
        yellow: GREEN,
        orange: GREEN,
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        xl: "calc(var(--radius) + 4px)",
        "2xl": "calc(var(--radius) + 8px)",
      },
      boxShadow: {
        card: "0 1px 2px rgba(16, 24, 20, 0.04)",
        "card-hover": "0 6px 20px rgba(16, 24, 20, 0.10)",
        header: "0 1px 0 rgba(16, 24, 20, 0.06)",
        menu: "0 12px 32px rgba(16, 24, 20, 0.12)",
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
        "slide-down": {
          from: { opacity: "0", transform: "translateY(-8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.3s ease-out",
        "slide-down": "slide-down 0.18s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
