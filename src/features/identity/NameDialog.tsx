"use client";

import { Dialog } from "@/components/ui/Dialog";
import { NameForm } from "./NameForm";

export function NameDialog({
  open,
  onOpenChange,
  dismissible = true,
}: {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  dismissible?: boolean;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      dismissible={dismissible}
      title={dismissible ? "Change your name" : "Before you jump in"}
      description="This is how others in the room will see you. You can change it any time."
    >
      <NameForm submitLabel="Save" onDone={() => onOpenChange?.(false)} />
    </Dialog>
  );
}
