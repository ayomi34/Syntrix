import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Badges live inside the green-and-white palette only. Amber, blue and sky
 * variants were removed — status is communicated with green tints, solid
 * green and neutral greys instead.
 */
const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-emerald-200 bg-emerald-50 text-emerald-700",
        solid: "border-transparent bg-emerald-500 text-white",
        outline: "border-slate-200 bg-white text-slate-600",
        muted: "border-transparent bg-slate-100 text-slate-600",
        warning: "border-transparent bg-slate-200 text-slate-700",
        destructive: "border-transparent bg-emerald-900 text-white",
        info: "border-transparent bg-emerald-100 text-emerald-800",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
