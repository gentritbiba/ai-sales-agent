import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center justify-center rounded-full border px-2.5 py-0.5 text-xs font-medium w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1.5 [&>svg]:pointer-events-none transition-all duration-200",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary/20 text-primary shadow-sm",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground",
        destructive:
          "border-transparent bg-destructive/20 text-destructive shadow-sm",
        outline:
          "text-foreground border-border/50 bg-transparent",
        success:
          "border-transparent bg-[#10b981]/20 text-[#10b981] shadow-sm",
        warning:
          "border-transparent bg-[#f59e0b]/20 text-[#f59e0b] shadow-sm",
        info:
          "border-transparent bg-[#3b82f6]/20 text-[#3b82f6] shadow-sm",
        purple:
          "border-transparent bg-[#8b5cf6]/20 text-[#8b5cf6] shadow-sm",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "span"

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
