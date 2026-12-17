import { promises as fs } from "node:fs";
import path from "node:path";

const EMOJI_DIR = path.join(process.cwd(), "node_modules", "emoji-datasource-apple", "img", "apple", "64");
const CODE_PATTERN = /^[0-9a-f]{2,6}(?:-[0-9a-f]{2,6}){0,12}$/;

const globalEmojiCache = globalThis as unknown as {
  __gosipAppleEmojiCache?: Map<string, Uint8Array | null>;
};
const cache = (globalEmojiCache.__gosipAppleEmojiCache ??= new Map<string, Uint8Array | null>());
const MAX_CACHE_ENTRIES = 1200;

function remember(key: string, value: Uint8Array | null) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
  }
  cache.set(key, value);
}

async function readEmojiFile(code: string): Promise<Uint8Array | null> {
  if (cache.has(code)) return cache.get(code) ?? null;

  // Build ordered candidate filenames handling FE0F variation selector differences
  const candidates = new Set<string>([code]);
  const withoutFe0f = code
    .split("-")
    .filter((part) => part !== "fe0f")
    .join("-");
  if (withoutFe0f) candidates.add(withoutFe0f);

  // Some emojis in emoji-datasource-apple include -fe0f (e.g. 2764-fe0f) while input may omit it (2764)
  if (!code.includes("-fe0f")) {
    candidates.add(`${code}-fe0f`);
    // Keycap / ZWJ variants where fe0f precedes 20e3 or 200d
    if (code.includes("-20e3")) {
      candidates.add(code.replace("-20e3", "-fe0f-20e3"));
    }
    if (code.includes("-200d-")) {
      candidates.add(code.replace("-200d-", "-fe0f-200d-"));
    }
  }

  for (const candidate of candidates) {
    if (!CODE_PATTERN.test(candidate)) continue;
    const filePath = path.join(EMOJI_DIR, `${candidate}.png`);
    try {
      const buf = await fs.readFile(filePath);
      const bytes = new Uint8Array(buf);
      remember(code, bytes);
      return bytes;
    } catch {
      // try next candidate
    }
  }

  remember(code, null);
  return null;
}

type Context = { params: Promise<{ code: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { code: raw } = await params;
  const code = raw.toLowerCase().replace(/\.png$/i, "");
  if (!CODE_PATTERN.test(code)) {
    return new Response("Invalid emoji code", { status: 400 });
  }

  const data = await readEmojiFile(code);
  if (!data) {
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "public, max-age=86400" },
    });
  }

  return new Response(Buffer.from(data), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Content-Length": String(data.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
