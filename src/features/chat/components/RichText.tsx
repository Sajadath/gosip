"use client";

import { Fragment, type ReactNode } from "react";
import { EmojiText } from "@/components/ui/AppleEmoji";
import { useAuth } from "@/features/auth/store";
import { cn } from "@/lib/cn";
import { usersApi } from "../api";
import { useRoomUi } from "../stores/room";

const URL_PATTERN = /(https?:\/\/[^\s<>"]+[^\s<>".,:;!?)\]'])/gi;
const MENTION_PATTERN = /(^|[\s(\[{])(@[a-zA-Z][a-zA-Z0-9_]{2,23})\b/g;

async function openMentionProfile(rawHandle: string) {
  const username = rawHandle.replace(/^@+/, "").toLowerCase();
  const member = useRoomUi.getState().members.find((m) => m.username.toLowerCase() === username);
  if (member) {
    useRoomUi.getState().openProfile(member.id);
    return;
  }
  try {
    const res = await usersApi.search(username);
    const exact = res.users.find((u) => u.username.toLowerCase() === username);
    if (exact) useRoomUi.getState().openProfile(exact.id);
  } catch {
    // ignore lookup failure
  }
}

function renderMentionsAndEmojis(text: string, mine: boolean | undefined, myUsername: string | undefined): ReactNode {
  MENTION_PATTERN.lastIndex = 0;
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = MENTION_PATTERN.exec(text)) !== null) {
    const prefix = match[1];
    const handle = match[2];
    const mentionStart = match.index + prefix.length;

    if (mentionStart > cursor) {
      nodes.push(
        <Fragment key={`t-${cursor}`}>
          <EmojiText text={text.slice(cursor, mentionStart)} emojiSize={20} />
        </Fragment>,
      );
    }

    const isMe = !!myUsername && handle.slice(1).toLowerCase() === myUsername.toLowerCase();
    nodes.push(
      <button
        key={`m-${mentionStart}`}
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          void openMentionProfile(handle);
        }}
        className={cn(
          "inline rounded-md px-1 py-0.5 font-semibold transition-colors",
          mine
            ? isMe
              ? "bg-white/25 text-white hover:bg-white/35"
              : "bg-white/15 text-white hover:bg-white/25"
            : isMe
              ? "bg-accent text-accent-ink hover:bg-accent-hover"
              : "bg-accent-subtle text-accent-text hover:bg-accent/25",
        )}
      >
        {handle}
      </button>,
    );

    cursor = mentionStart + handle.length;
  }

  if (cursor === 0) {
    return <EmojiText text={text} emojiSize={20} />;
  }
  if (cursor < text.length) {
    nodes.push(
      <Fragment key={`t-${cursor}`}>
        <EmojiText text={text.slice(cursor)} emojiSize={20} />
      </Fragment>,
    );
  }
  return nodes;
}

function formatted(text:string,mine?:boolean,username?:string){
 return text.split(/(```[\s\S]+?```|`[^`\n]+`|\*\*[^*\n]+\*\*|~~[^~\n]+~~|__[^_\n]+__|\*[^*\n]+\*)/g).map((part,i)=>{
 const inner=part.slice(2,-2)
 if(i%2===0)return <Fragment key={i}>{renderMentionsAndEmojis(part,mine,username)}</Fragment>
 if(part.startsWith('```'))return <pre key={i} className="my-1 overflow-auto rounded bg-black/15 p-2 font-mono text-sm">{part.slice(3,-3)}</pre>
 if(part.startsWith('`'))return <code key={i} className="rounded bg-black/15 px-1">{part.slice(1,-1)}</code>
 if(part.startsWith('**'))return <strong key={i}>{renderMentionsAndEmojis(inner,mine,username)}</strong>
 if(part.startsWith('~~'))return <del key={i}>{inner}</del>
 if(part.startsWith('__'))return <u key={i}>{inner}</u>
 return <em key={i}>{part.slice(1,-1)}</em>
 })
}
export function RichText({
  text,
  mine,
  bare,
}: {
  text: string;
  mine?: boolean;
  bare?: boolean;
}) {
  const { user } = useAuth();

  if (bare) {
    return (
      <span className="inline-flex flex-wrap items-center gap-1">
        <EmojiText text={text} emojiSize={48} emojiClassName="!mx-0 !align-middle drop-shadow-sm" />
      </span>
    );
  }

  const parts = text.split(URL_PATTERN);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <a
            key={index}
            href={part}
            target="_blank"
            rel="noopener noreferrer nofollow"
            onClick={(event) => event.stopPropagation()}
            className={cn(
              "break-all font-medium underline underline-offset-2 transition-colors",
              mine
                ? "text-white decoration-white/60 hover:decoration-white"
                : "text-accent-text decoration-accent-text/45 hover:decoration-accent-text",
            )}
          >
            {part}
          </a>
        ) : (
          <Fragment key={index}>{formatted(part, mine, user?.username)}</Fragment>
        ),
      )}
    </>
  );
}
