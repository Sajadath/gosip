import { Redis } from "@upstash/redis";

const redis = Redis.fromEnv();

export async function POST(req) {
  try {
    let { value, name } = await req.json();

    if (!value) {
      return Response.json(
        { success: false, message: "Value is required" },
        { status: 400 },
      );
    }

    const id = Date.now().toString();
    if (!name) name = "UNKNOWN";

    if (typeof value !== "string") value = JSON.stringify(value);

    await redis.hset("texts", { id, value, name });

    return Response.json({
      success: true,
      data: { id, value, name },
    });
  } catch (error) {
    return Response.json(
      { success: false, error: error.message },
      { status: 500 },
    );
  }
}
