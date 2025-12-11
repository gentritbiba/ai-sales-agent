import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-lg border border-border/50 bg-muted/30 px-4 py-2 text-sm text-foreground placeholder:text-muted-foreground",
        "transition-all duration-200 outline-none",
        "hover:border-border hover:bg-muted/50",
        "focus:border-primary/50 focus:bg-muted/40 focus:ring-2 focus:ring-primary/20",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        "file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export { Input }
