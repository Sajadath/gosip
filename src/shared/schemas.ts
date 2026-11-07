import { z } from "zod";
import { LIMITS } from "./chat";

export const idSchema = z.string().regex(/^[A-Za-z0-9_-]{6,64}$/, "Invalid id");

export const nameSchema = z
  .string()
  .trim()
  .min(1, "Name is required")
  .max(LIMITS.maxNameLength, `Name must be at most ${LIMITS.maxNameLength} characters`);

export const createMessageSchema = z.object({
  id: idSchema.optional(),
  text: z
    .string()
    .max(LIMITS.maxTextLength, `Message must be at most ${LIMITS.maxTextLength} characters`)
    .refine((value) => value.trim().length > 0, "Message cannot be empty"),
  name: nameSchema,
  senderId: idSchema.optional(),
  replyToId: idSchema.optional(),
});
export type CreateMessageInput = z.infer<typeof createMessageSchema>;

const waveformSchema = z
  .string()
  .transform((raw, ctx) => {
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      ctx.addIssue({ code: "custom", message: "Invalid waveform" });
      return z.NEVER;
    }
  })
  .pipe(z.array(z.number().min(0).max(1)).max(LIMITS.waveformBars * 2))
  .transform((peaks) => peaks.map((value) => Math.round(value * 100) / 100));

export const uploadFieldsSchema = z.object({
  id: idSchema.optional(),
  text: z.string().max(LIMITS.maxTextLength).optional().default(""),
  name: nameSchema.catch("Anonymous"),
  senderId: idSchema.optional().catch(undefined),
  replyToId: idSchema.optional().catch(undefined),
  voice: z
    .enum(["1"])
    .optional()
    .catch(undefined)
    .transform((value) => value === "1"),
  duration: z.coerce.number().min(0).max(LIMITS.maxVoiceSeconds).optional().catch(undefined),
  waveform: waveformSchema.optional().catch(undefined),
});

export const typingSchema = z.object({
  clientId: idSchema,
  name: nameSchema,
  activity: z.enum(["typing", "recording"]).catch("typing"),
});

export const listQuerySchema = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(LIMITS.pageSize),
});

export const createRoomSchema = z.object({
  title: z
    .string()
    .trim()
    .max(LIMITS.maxRoomTitleLength, `Room names can be up to ${LIMITS.maxRoomTitleLength} characters`)
    .optional(),
  clientId: idSchema,
  name: nameSchema,
});

const EMOJI_CHARS = /^[\p{Extended_Pictographic}\p{Emoji_Component}\u200d\ufe0f\u20e3]+$/u;
const EMOJI_BASE = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u;

export const emojiSchema = z
  .string()
  .min(1)
  .max(32)
  .refine((value) => EMOJI_CHARS.test(value) && EMOJI_BASE.test(value), "Not an emoji");

export const reactionSchema = z.object({
  emoji: emojiSchema,
  clientId: idSchema,
  name: nameSchema,
});
