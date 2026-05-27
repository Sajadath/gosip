import { NextResponse } from "next/server";
import { readJsonFile } from "@/app/api/local/localHelper";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const pv = !!searchParams.get("pv");

  try {
    const data = await readJsonFile(pv);

    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Failed to read data" }, { status: 500 });
  }
}
