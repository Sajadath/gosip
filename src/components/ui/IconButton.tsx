"use client";

import { Button, type ButtonProps } from "./Button";
import { Tip } from "./Tip";

type IconButtonProps = Omit<ButtonProps, "size"> & {
  label: string;
  size?: "icon" | "icon-sm";
  tooltip?: boolean;
  tooltipSide?: "top" | "bottom" | "left" | "right";
};

export function IconButton({
  label,
  variant = "ghost",
  size = "icon",
  tooltip = true,
  tooltipSide,
  ...props
}: IconButtonProps) {
  const button = <Button aria-label={label} variant={variant} size={size} {...props} />;
  if (!tooltip) return button;
  return (
    <Tip label={label} side={tooltipSide}>
      {button}
    </Tip>
  );
}
