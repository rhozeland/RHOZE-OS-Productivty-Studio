import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { motion } from "framer-motion";

import { spring } from "@/lib/motion";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "rhoze-liquid-btn inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium ring-offset-background transition-[color,background-color,border-color,box-shadow,opacity] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "rhoze-glass-interactive bg-primary text-primary-foreground hover:bg-primary/90 shadow-[0_10px_24px_-16px_rgba(35,31,32,0.55)]",
        destructive: "rhoze-liquid-ink bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-sm",
        // Outline and ghost follow theme tokens so dark mode keeps ink-or-paper labels.
        outline: "border border-border bg-background text-foreground shadow-[0_10px_24px_-18px_rgba(35,31,32,0.35)] backdrop-blur-xl hover:bg-muted",
        secondary: "border border-border bg-secondary text-secondary-foreground shadow-[0_10px_24px_-18px_rgba(35,31,32,0.28)] backdrop-blur-xl hover:bg-muted",
        ghost: "text-foreground hover:bg-muted",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-auto min-h-11 max-w-full whitespace-normal px-4 py-2 sm:h-10 sm:min-h-0 sm:whitespace-nowrap",
        sm: "h-auto min-h-11 max-w-full whitespace-normal px-3 py-2 sm:h-9 sm:min-h-0 sm:py-0 sm:whitespace-nowrap",
        lg: "h-auto min-h-11 max-w-full whitespace-normal px-6 py-2 sm:h-11 sm:px-8 sm:whitespace-nowrap",
        icon: "h-11 w-11 shrink-0 sm:h-10 sm:w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const classes = cn(buttonVariants({ variant, size, className }));
    if (asChild) return <Slot className={classes} ref={ref} {...props} />;
    // Tactile press: every button dips to 95% on the shared spring.
    return <motion.button className={classes} ref={ref} whileTap={{ scale: 0.95 }} transition={spring} {...(props as object)} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
