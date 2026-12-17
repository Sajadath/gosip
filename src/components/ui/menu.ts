export const menuContentClass =
  "tg-menu z-[150] min-w-52 max-w-[calc(100vw-24px)] max-h-[min(calc(var(--radix-popper-available-height,75dvh)-16px),75dvh)] overflow-y-auto overflow-x-hidden rounded-[18px] p-1.5 data-[state=open]:animate-pop-in data-[state=closed]:animate-pop-out origin-[var(--radix-dropdown-menu-content-transform-origin,var(--radix-context-menu-content-transform-origin))]";

export const menuItemClass =
  "flex h-9 cursor-pointer select-none items-center gap-2.5 rounded-xl px-2.5 text-sm text-ink outline-none transition-colors duration-100 data-[highlighted]:bg-raised data-[disabled]:pointer-events-none data-[disabled]:opacity-40 [&_svg]:size-4 [&_svg]:text-muted data-[highlighted]:[&_svg]:text-ink";

export const menuDangerItemClass = "text-danger [&_svg]:!text-danger data-[highlighted]:bg-danger-subtle";

export const menuSeparatorClass = "my-1 h-px bg-line";
