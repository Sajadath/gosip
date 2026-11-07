export const menuContentClass =
  "z-[150] min-w-48 overflow-hidden rounded-2xl bg-elevated/95 p-1.5 shadow-[0_24px_64px_-12px_rgb(0_0_0/0.8)] ring-1 ring-line-strong backdrop-blur-xl data-[state=open]:animate-pop-in data-[state=closed]:animate-pop-out origin-[var(--radix-dropdown-menu-content-transform-origin,var(--radix-context-menu-content-transform-origin))]";

export const menuItemClass =
  "flex h-10 cursor-pointer select-none items-center gap-3 rounded-xl px-3 text-sm text-ink outline-none transition-colors data-[highlighted]:bg-white/[0.08] data-[disabled]:pointer-events-none data-[disabled]:opacity-40 [&_svg]:size-[18px] [&_svg]:text-muted data-[highlighted]:[&_svg]:text-ink";

export const menuDangerItemClass = "text-danger [&_svg]:!text-danger data-[highlighted]:bg-danger/10";

export const menuSeparatorClass = "my-1 h-px bg-line";
