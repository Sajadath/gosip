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
          sideOffset={6}
          className="z-[200] rounded-md bg-ink px-2 py-1 text-xs font-medium text-canvas shadow-md data-[state=closed]:animate-fade-out data-[state=delayed-open]:animate-pop-in"
        >
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
