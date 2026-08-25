import "server-only";
import { put } from "@vercel/blob";

const MAX_RECEIPT_BYTES = 10 * 1024 * 1024; // 10MB

export async function uploadReceiptPhoto(file: File): Promise<string> {
  if (file.size > MAX_RECEIPT_BYTES) {
    throw new Error("Receipt photo must be smaller than 10MB.");
  }
  if (!file.type.startsWith("image/")) {
    throw new Error("Receipt must be an image file.");
  }

  const blob = await put(`receipts/${Date.now()}-${file.name}`, file, {
    access: "public",
    addRandomSuffix: true,
  });

  return blob.url;
}
