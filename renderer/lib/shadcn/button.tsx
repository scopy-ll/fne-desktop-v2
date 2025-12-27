import * as React from "react"

import { cn } from "../utils"

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link"
  size?: "default" | "sm" | "lg" | "icon"
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", ...props }, ref) => {
    const variants = {
      default: "bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:from-indigo-700 hover:to-purple-700 active:from-indigo-800 active:to-purple-800 shadow-md shadow-indigo-500/30",
      destructive: "bg-red-500 text-white hover:bg-red-600 active:bg-red-700 shadow-md shadow-red-500/30",
      outline: "border border-slate-300 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-900 hover:border-slate-400",
      secondary: "bg-slate-100 text-slate-900 hover:bg-slate-200 active:bg-slate-300",
      ghost: "hover:bg-slate-100 active:bg-slate-200 text-slate-900",
      link: "text-indigo-600 underline-offset-4 hover:underline hover:text-indigo-700",
    }

    const sizes = {
      default: "h-10 px-4 py-2 rounded-lg text-sm font-semibold",
      sm: "h-8 px-3 rounded-lg text-xs font-semibold",
      lg: "h-12 px-8 rounded-lg text-base font-semibold",
      icon: "h-10 w-10 p-0 rounded-lg",
    }

    return (
      <button
        className={cn(
          "inline-flex items-center justify-center whitespace-nowrap transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed",
          variants[variant],
          sizes[size],
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button }
