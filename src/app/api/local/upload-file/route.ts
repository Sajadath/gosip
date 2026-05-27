import { NextResponse } from "next/server";
import {
  readJsonFile,
  writeJsonFile,
  saveUploadedFile,
  SavedDataItem,
} from "@/app/api/local/localHelper";

export async function POST(request: Request) {
  const { searchParams } = new URL(request.url);
  const pv = !!searchParams.get("pv");
  try {
    const form = await request.formData();
    const file = form.get("file") as File | null;
    const text = form.get("text")?.toString() || "";
    const rawReply = (form.get("replyTo") as string) || undefined;
    const replyTo = rawReply ? JSON.parse(rawReply) : undefined;

    const nameFromForm = form.get("name")?.toString();

    if (!file) {
      return NextResponse.json({ error: "file is required" }, { status: 400 });
    }

    const MAX_SIZE = 500 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: "File too large (max 500MB)" },
        { status: 413 },
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const storedFileName = await saveUploadedFile(
      buffer,
      (file as any).name || nameFromForm || "file",
      pv,
    );

    const downloadLink = `/api/local/download-file${pv ? "-pv" : ""}/${encodeURIComponent(storedFileName)}`;

    const id = Date.now().toString();
    const date = new Date().toISOString();
    const name = nameFromForm || (file as any)?.name || storedFileName;

    const savedData = await readJsonFile(pv);
    const newDataArray: SavedDataItem[] = [
      ...savedData,
      {
        id,
        value: text || "",
        name,
        date,
        downloadAbleContent: {
          link: downloadLink,
          filename: storedFileName,
          fileSize: file.size,
        },
        replyTo: replyTo || undefined,
      },
    ];

    await writeJsonFile(newDataArray, pv);

    return NextResponse.json(
      {
        id,
        downloadAbleContent: { link: downloadLink, filename: storedFileName },
      },
      { status: 201 },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message || error.cause || "UNKNOW ERROR"
            : "Failed to save file",
      },
      { status: 500 },
    );
  }
}
