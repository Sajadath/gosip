import { Dialog } from "@/components/ui/Dialog";
import { useSend } from "../hooks/useMessageActions";
import { useToggleReaction } from "../hooks/useReactions";
import type { Room, Message } from "@/shared/chat";
import { useState } from "react";
import { Plus } from "lucide-react";
export function NewPoll({ room, close }: { room: Room; close: () => void }) {
  const send = useSend(room);
  const [count, update] = useState(2);
  return (
    <Dialog open title="New poll" onOpenChange={close}>
      <form
        className="mt-4 grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const lines = new FormData(e.currentTarget)
            .getAll("text")
            .map((v) => String(v).trim())
            .filter(Boolean);
          if (lines.length < 3) return;
          send({ text: "[Poll] " + lines.join("\n") });
          close();
        }}
      >
        {Array.from({ length: count + 1 }, (_, i) => (
          <input
            key={i}
            className="rounded-lg bg-raised p-2 text-sm"
            name="text"
            placeholder={i ? "Option " + i : "Question"}
            maxLength={120}
            required={i < 3}
            pattern={".*\\S.*"}
          />
        ))}
        {count < 6 && (
          <button type="button" className="flex items-center gap-2 text-sm" onClick={() => update(count + 1)}>
            <Plus size={16} />
            Add option
          </button>
        )}
        <button className="rounded-lg bg-accent p-2 text-accent-ink">Post public multi-choice poll</button>
      </form>
    </Dialog>
  );
}
export function Poll({ message, room }: { message: Message; room: Room }) {
  const vote = useToggleReaction(room);
  const [title, ...options] = message.text.split("\n");
  return (
    <div className="grid min-w-40 gap-1 whitespace-normal">
      <strong>{title.slice(7)}</strong>
      {options.slice(0, 6).map((line, i) => {
        const emoji = i + 1 + "\uFE0F\u20E3";
        const count = message.reactions?.find((r) => r.emoji === emoji)?.users.length ?? 0;
        return (
          <button
            key={i}
            className="flex items-center justify-between gap-3 rounded border border-current/30 p-2 text-left text-sm"
            onClick={(e) => {
              e.stopPropagation();
              vote(message, emoji);
            }}
          >
            <span>
              {emoji} {line}
            </span>
            <b>{count}</b>
          </button>
        );
      })}
    </div>
  );
}
