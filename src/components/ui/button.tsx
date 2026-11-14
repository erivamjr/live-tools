import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva("inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-400 disabled:opacity-50 disabled:cursor-not-allowed", {
  variants: {
    variant: {
      default: "bg-violet-600 text-white hover:bg-violet-500",
      outline: "border border-border bg-card text-foreground hover:border-violet-500/70 hover:bg-violet-500/10",
    },
  },
  defaultVariants: { variant: "default" },
});

export function Button({ className, variant, ...props }: ComponentProps<"button"> & { variant?: "default" | "outline" }) {
  return <button type="button" className={cn(buttonVariants({ variant }), className)} {...props} />;
}
