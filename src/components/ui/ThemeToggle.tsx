"use client";

import { Moon, Sun } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";
import { Tip } from "@/components/ui/Tip";
import { cn } from "@/lib/cn";
import { toggleTheme } from "@/lib/theme";

export function ThemeToggle({ className }: { className?: string }) {
  return (
    <Tip label="Toggle appearance" side="bottom">
      <button
        type="button"
        onClick={toggleTheme}
        className={buttonClass({ variant: "ghost", size: "icon", className: cn("relative", className) })}
      >
        <span className="theme-show-dark items-center justify-center">
          <Sun aria-hidden="true" />
          <span className="sr-only">Switch to light theme</span>
        </span>
        <span className="theme-show-light items-center justify-center">
          <Moon aria-hidden="true" />
          <span className="sr-only">Switch to dark theme</span>
        </span>
      </button>
    </Tip>
  );
}
