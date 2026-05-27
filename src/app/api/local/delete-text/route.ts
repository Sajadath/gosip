import {
  readJsonFile,
  writeJsonFile,
  getUploadedFilePath,
} from "@/app/api/local/localHelper";
import { NextResponse } from "next/server";
import fs from "fs";

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const pv = !!searchParams.get("pv");
  try {
    const { id } = await request.json();

    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    const data = await readJsonFile(pv);
    const itemToDelete = data.find((item) => item.id === id);

    const filtered = data.filter((item) => item.id !== id);

    // if there is an uploaded file referenced, try to delete it
    try {
      if (itemToDelete?.downloadAbleContent?.filename) {
        const filePath = getUploadedFilePath(
          itemToDelete.downloadAbleContent.filename,
          pv,
        );
        if (fs.existsSync(filePath)) {
          await fs.promises.unlink(filePath);
        }
      }
    } catch (err) {
      console.error("Failed to delete uploaded file:", err);
    }

    await writeJsonFile(filtered, pv);

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to delete data" },
      { status: 500 },
    );
  }
}
