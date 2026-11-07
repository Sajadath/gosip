"use client";

import { Tooltip } from "radix-ui";
import type { ReactNode } from "react";

export function Tip({
  label,
  children,
  side = "top",
}: {
  label: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side={side}
          sideOffset={8}
          className="z-[200] rounded-lg bg-raised px-2.5 py-1.5 text-xs font-medium text-ink shadow-xl ring-1 ring-line-strong data-[state=closed]:animate-fade-out data-[state=delayed-open]:animate-pop-in"
        >
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
