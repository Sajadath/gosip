import { NextResponse } from "next/server";
import {
  readJsonFile,
  SavedDataItem,
  writeJsonFile,
} from "@/app/api/local/localHelper";

export async function POST(request: Request) {
  const { searchParams } = new URL(request.url);
  const pv = !!searchParams.get("pv");

  try {
    const body: Partial<SavedDataItem> = await request.json();

    let { value, name } = body;
    const { downloadAbleContent, replyTo } = body;

    if (!value && !downloadAbleContent) {
      return NextResponse.json({ error: "value is required" }, { status: 400 });
    }
    if (!name) name = "UNKNOWN";

    const id = Date.now().toString();
    const date = new Date().toISOString();
    if (typeof value !== "string" && value !== undefined)
      value = JSON.stringify(value);

    const savedData = await readJsonFile(pv);
    const newDataArray: SavedDataItem[] = [
      ...savedData,
      {
        id,
        value: value ?? "",
        name,
        date,
        downloadAbleContent,
        replyTo: replyTo || undefined,
      },
    ];

    await writeJsonFile(newDataArray, pv);

    return NextResponse.json({ id, value }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message || error.cause || "UNKNOW ERROR"
            : "Failed to save data",
      },
      { status: 500 },
    );
  }
}
