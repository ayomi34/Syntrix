import type { Config } from "tailwindcss";

/**
 * SYNTRIX design system — a strict two-colour palette.
 *
 * The interface renders in **brand green and white only**. There is no third
 * hue anywhere:
 *
 *  1. `GREEN` is the single chromatic ramp (brand green #20BE70 at the core).
 *  2. `INK` is a green-tinted neutral ramp used for text, borders and
 *     surfaces — every value is a shade of green, never grey, blue or yellow.
 *  3. Every other Tailwind colour name (red, amber, yellow, orange, sky,
 *     blue, cyan, indigo, violet, purple, pink, teal, lime, slate, gray …)
 *     is aliased onto those two ramps, so a stray `bg-sky-500` or
 *     `text-amber-700` renders green instead of introducing a new colour.
 *
 * The compiled stylesheet therefore contains nothing but greens and whites.
 */

/** The brand green ramp — the only chromatic colours in the product. */
const GREEN = {
  50: "#F1FBF5",
  100: "#DDF5E7",
  200: "#BCE9CF",
  300: "#8AD9AF",
  400: "#4CC489",
  500: "#20BE70", // Kaggle green
  600: "#16A75F",
  700: "#108A4E",
  800: "#0D6C3F",
  900: "#0A5131",
  950: "#06301F",
};

/**
 * Green-tinted neutrals. These read as "white surface" and "dark green ink"
 * rather than grey, keeping the two-colour rule intact: ink, borders and
 * muted surfaces are all green.
 */
const INK = {
  50: "#F4FAF6",
  100: "#E9F4EE",
  200: "#D7E9DF",
  300: "#B6D3C4",
  400: "#6E9A83",
  500: "#567E6A",
  600: "#3F6755",
  700: "#2E5042",
  800: "#1D3B30",
  900: "#102A21",
  950: "#071813",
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
          ...GREEN,
          DEFAULT: GREEN[500],
          foreground: "#FFFFFF",
          tint: "#F4FAF6",
        },
        /* Green-tinted neutrals: ink, borders and muted surfaces. */
        slate: INK,
        gray: INK,
        zinc: INK,
        neutral: INK,
        stone: INK,
        /* Every remaining hue folds onto the green ramp. The interface can
           never render red, amber, yellow, orange, sky, blue, cyan, indigo,
           violet, purple, pink, teal or lime. */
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
        red: GREEN,
        rose: GREEN,
        amber: GREEN,
        yellow: GREEN,
        orange: GREEN,
      },
      fontSize: {
        xs: ["0.75rem", { lineHeight: "1.05rem" }],
        sm: ["0.8125rem", { lineHeight: "1.2rem" }],
        base: ["0.9375rem", { lineHeight: "1.5rem" }],
        lg: ["1.0625rem", { lineHeight: "1.65rem" }],
        xl: ["1.1875rem", { lineHeight: "1.75rem" }],
        "2xl": ["1.375rem", { lineHeight: "1.9rem" }],
        "3xl": ["1.75rem", { lineHeight: "2.1rem" }],
        "4xl": ["2.125rem", { lineHeight: "2.4rem" }],
        "5xl": ["2.75rem", { lineHeight: "1.08" }],
        "6xl": ["3.5rem", { lineHeight: "1.04" }],
        /* Fluid sizes: they scale with the viewport between phone and desktop.
           `display` carries the hero, `headline` a section heading, `title` a
           card heading and `lead` a paragraph of supporting copy. */
        display: [
          "clamp(2.25rem, 6.6vw, 4.5rem)",
          { lineHeight: "1.02", letterSpacing: "-0.032em" },
        ],
        headline: [
          "clamp(1.75rem, 3.6vw, 2.75rem)",
          { lineHeight: "1.12", letterSpacing: "-0.024em" },
        ],
        title: [
          "clamp(1.3125rem, 2.4vw, 1.875rem)",
          { lineHeight: "1.24", letterSpacing: "-0.018em" },
        ],
        lead: [
          "clamp(1.0625rem, 1.35vw, 1.3125rem)",
          { lineHeight: "1.68" },
        ],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        xl: "calc(var(--radius) + 4px)",
        "2xl": "calc(var(--radius) + 8px)",
      },
      boxShadow: {
        /* Every shadow is green-tinted: the stylesheet contains no black. */
        sm: "0 1px 2px rgba(10, 81, 49, 0.08)",
        DEFAULT: "0 1px 3px rgba(10, 81, 49, 0.10)",
        md: "0 4px 6px -1px rgba(10, 81, 49, 0.12)",
        lg: "0 10px 15px -3px rgba(10, 81, 49, 0.14)",
        xl: "0 20px 25px -5px rgba(10, 81, 49, 0.16)",
        "2xl": "0 25px 50px -12px rgba(10, 81, 49, 0.18)",
        inner: "inset 0 2px 4px rgba(10, 81, 49, 0.08)",
        none: "none",
        card: "0 1px 2px rgba(10, 81, 49, 0.06)",
        "card-hover": "0 6px 20px rgba(10, 81, 49, 0.14)",
        header: "0 1px 0 rgba(10, 81, 49, 0.08)",
        menu: "0 12px 32px rgba(10, 81, 49, 0.16)",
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
        marquee: {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-50%)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.3s ease-out",
        "slide-down": "slide-down 0.18s ease-out",
        marquee: "marquee 38s linear infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
