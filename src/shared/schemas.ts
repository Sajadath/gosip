import { z } from "zod";
import { LIMITS } from "./chat";

export const idSchema = z.string().regex(/^[A-Za-z0-9_-]{6,64}$/, "Invalid id");

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .transform((value) => value.replace(/^@+/, ""))
  .pipe(
    z
      .string()
      .min(LIMITS.minUsernameLength, `Username must be at least ${LIMITS.minUsernameLength} characters`)
      .max(LIMITS.maxUsernameLength, `Username must be at most ${LIMITS.maxUsernameLength} characters`)
      .regex(/^[a-z][a-z0-9_]*$/, "Username must start with a letter and use only letters, numbers, or _"),
  );

export const nameSchema = z
  .string()
  .trim()
  .min(1, "Name is required")
  .max(LIMITS.maxNameLength, `Name must be at most ${LIMITS.maxNameLength} characters`);

export const bioSchema = z
  .string()
  .trim()
  .max(LIMITS.maxBioLength, `Bio must be at most ${LIMITS.maxBioLength} characters`);

export const passwordSchema = z
  .string()
  .min(LIMITS.minPasswordLength, `Password must be at least ${LIMITS.minPasswordLength} characters`)
  .max(LIMITS.maxPasswordLength, `Password must be at most ${LIMITS.maxPasswordLength} characters`);

export const registerSchema = z.object({
  username: usernameSchema,
  displayName: nameSchema,
  password: passwordSchema,
  bio: bioSchema.optional().default(""),
});

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required").max(64),
  password: z.string().min(1, "Password is required").max(LIMITS.maxPasswordLength),
});

export const updateProfileSchema = z.object({
  displayName: nameSchema.optional(),
  username: usernameSchema.optional(),
  bio: bioSchema.optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required").max(LIMITS.maxPasswordLength),
  newPassword: passwordSchema,
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, "Password is required").max(LIMITS.maxPasswordLength),
});

export const adminCreateUserSchema = z.object({
  username: usernameSchema,
  displayName: nameSchema,
  password: passwordSchema,
  bio: bioSchema.optional().default(""),
  isAdmin: z.boolean().optional().default(false),
});

export const adminUpdateUserSchema = z.object({
  username: usernameSchema.optional(),
  displayName: nameSchema.optional(),
  bio: bioSchema.optional(),
  newPassword: passwordSchema.optional(),
  revokeSessionsOnPasswordChange: z.boolean().optional().default(true),
  isAdmin: z.boolean().optional(),
  status: z.enum(["active", "suspended", "banned"]).optional(),
  suspendedUntil: z.string().datetime().nullable().optional(),
  suspendMinutes: z.number().int().min(1).max(525_600 * 5).nullable().optional(),
  moderationReason: z.string().trim().max(300).optional(),
  clearAvatar: z.boolean().optional(),
  chatBgPreset: z
    .enum(["default", "aurora", "ocean", "sunset", "emerald", "obsidian", "custom"])
    .optional(),
  chatBgBlur: z.number().int().min(0).max(20).optional(),
  chatBgDim: z.number().int().min(0).max(80).optional(),
  clearChatBg: z.boolean().optional(),
});

export const createMessageSchema = z.object({
  id: idSchema.optional(),
  text: z
    .string()
    .max(LIMITS.maxTextLength, `Message must be at most ${LIMITS.maxTextLength} characters`)
    .refine((value) => value.trim().length > 0, "Message cannot be empty"),
  replyToId: idSchema.optional(),
});
export type CreateMessageInput = z.infer<typeof createMessageSchema>;

export const editMessageSchema = z.object({
  text: z
    .string()
    .max(LIMITS.maxTextLength, `Message must be at most ${LIMITS.maxTextLength} characters`)
    .refine((value) => value.trim().length > 0, "Message cannot be empty"),
});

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
  activity: z.enum(["typing", "recording"]).catch("typing"),
});

export const listQuerySchema = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(LIMITS.pageSize),
});

export const roomPasswordSchema = z
  .string()
  .min(LIMITS.minRoomPasswordLength, `Room password must be at least ${LIMITS.minRoomPasswordLength} characters`)
  .max(LIMITS.maxRoomPasswordLength, `Room password must be at most ${LIMITS.maxRoomPasswordLength} characters`);

export const createRoomSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Group name is required")
    .max(LIMITS.maxRoomTitleLength, `Group name can be up to ${LIMITS.maxRoomTitleLength} characters`),
  description: z
    .string()
    .trim()
    .max(LIMITS.maxRoomDescriptionLength, `Description can be up to ${LIMITS.maxRoomDescriptionLength} characters`)
    .optional()
    .default(""),
  password: roomPasswordSchema,
  allowMemberAdd: z.boolean().optional().default(false),
  memberUsernames: z.array(usernameSchema).max(50).optional().default([]),
});

export const updateRoomSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Group name cannot be empty")
    .max(LIMITS.maxRoomTitleLength, `Group name can be up to ${LIMITS.maxRoomTitleLength} characters`)
    .optional(),
  description: z
    .string()
    .trim()
    .max(LIMITS.maxRoomDescriptionLength, `Description can be up to ${LIMITS.maxRoomDescriptionLength} characters`)
    .optional(),
  pinnedMessageId: z.string().nullable().optional(),
  resetInviteCode: z.boolean().optional(),
  password: roomPasswordSchema.optional(),
  allowMemberAdd: z.boolean().optional(),
});

export const createDmSchema = z
  .object({
    username: usernameSchema.optional(),
    userId: idSchema.optional(),
    initialMessage: z
      .object({
        id: idSchema.optional(),
        text: z
          .string()
          .max(LIMITS.maxTextLength, `Message must be at most ${LIMITS.maxTextLength} characters`)
          .refine((value) => value.trim().length > 0, "Message cannot be empty"),
      })
      .optional(),
  })
  .refine((value) => !!value.username || !!value.userId, "Provide a username or userId");

export const addMemberSchema = z.object({
  username: usernameSchema.optional(),
  userId: idSchema.optional(),
}).refine((value) => !!value.username || !!value.userId, "Provide a username or userId");

export const updateMemberRoleSchema = z
  .object({
    role: z.enum(["admin", "member"]).optional(),
    canAddMembers: z.boolean().optional(),
  })
  .refine((value) => value.role !== undefined || value.canAddMembers !== undefined, "Provide role or permission update");

export const muteRoomSchema = z.object({
  muted: z.boolean(),
  /** Minutes to mute for; omit or null for indefinite mute when muted is true. */
  durationMinutes: z.number().int().min(1).max(525_600).nullable().optional(),
});

export const deleteRoomSchema = z.object({
  scope: z.enum(["me", "both"]).optional().default("both"),
});

export const leaveRoomSchema = z.object({
  deleteForEveryone: z.boolean().optional().default(false),
});

export const forwardMessageSchema = z
  .object({
    targetRoomIds: z.array(z.string().min(1).max(80)).max(20).optional().default([]),
    targetUserIds: z.array(idSchema).max(20).optional().default([]),
    comment: z.string().max(LIMITS.maxTextLength).optional().default(""),
  })
  .refine(
    (value) => value.targetRoomIds.length + value.targetUserIds.length > 0,
    "Select at least one chat or person to forward to",
  );

export const batchForwardSchema = z
  .object({
    messageIds: z.array(idSchema).min(1, "Select at least one message").max(50),
    targetRoomIds: z.array(z.string().min(1).max(80)).max(20).optional().default([]),
    targetUserIds: z.array(idSchema).max(20).optional().default([]),
    comment: z.string().max(LIMITS.maxTextLength).optional().default(""),
  })
  .refine(
    (value) => value.targetRoomIds.length + value.targetUserIds.length > 0,
    "Select at least one chat or person to forward to",
  );

export const batchDeleteMessagesSchema = z.object({
  messageIds: z.array(idSchema).min(1, "Select at least one message").max(100),
});

export const chatBgPresetSchema = z.enum([
  "default",
  "aurora",
  "ocean",
  "sunset",
  "emerald",
  "obsidian",
  "custom",
]);

export const updateChatBackgroundSchema = z.object({
  preset: chatBgPresetSchema.optional(),
  blur: z.number().int().min(0).max(20).optional(),
  dim: z.number().int().min(0).max(80).optional(),
  clearCustomImage: z.boolean().optional(),
});

export const kickMemberSchema = z.object({
  ban: z.boolean().optional().default(false),
  reason: z.string().trim().max(160).optional().default(""),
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
});

export const startStreamSchema = z.object({
  peerId: idSchema,
  title: z.string().trim().max(80).optional().default(""),
  hasAudio: z.boolean().optional().default(true),
});

export const updateStreamSchema = z.object({
  streamId: idSchema,
  title: z.string().trim().max(80).optional(),
  hasAudio: z.boolean().optional(),
});

export const stopStreamSchema = z.object({
  streamId: idSchema,
});

export const joinStreamSchema = z.object({
  streamId: idSchema,
  peerId: idSchema,
});

export const streamSignalSchema = z.object({
  streamId: idSchema,
  fromPeerId: idSchema,
  toPeerId: idSchema,
  signal: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("viewer-join") }),
    z.object({ kind: z.literal("viewer-leave") }),
    z.object({
      kind: z.literal("offer"),
      sdp: z.object({ type: z.literal("offer"), sdp: z.string().max(200_000).optional() }),
    }),
    z.object({
      kind: z.literal("answer"),
      sdp: z.object({ type: z.literal("answer"), sdp: z.string().max(200_000).optional() }),
    }),
    z.object({
      kind: z.literal("ice"),
      candidate: z.object({
        candidate: z.string().max(8_000).optional(),
        sdpMid: z.string().nullable().optional(),
        sdpMLineIndex: z.number().nullable().optional(),
        usernameFragment: z.string().nullable().optional(),
      }),
    }),
  ]),
});

