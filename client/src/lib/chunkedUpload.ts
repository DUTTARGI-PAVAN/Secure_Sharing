import { api } from "./api";

const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB — S3 minimum part size
const LARGE_FILE_THRESHOLD = 10 * 1024 * 1024; // 10MB

export function shouldUseChunkedUpload(file: File): boolean {
  return file.size > LARGE_FILE_THRESHOLD;
}

interface UploadProgressCallback {
  (percent: number): void;
}

export async function uploadFileChunked(
  file: File,
  folderId: string | null,
  onProgress?: UploadProgressCallback
): Promise<void> {
  const { data: initData } = await api.post("/api/files/multipart/initiate", {
    fileName: file.name,
    fileType: file.type || "application/octet-stream",
    fileSize: file.size,
    folderId,
  });

  const { uploadId, key, fileId } = initData;

  const totalParts = Math.ceil(file.size / CHUNK_SIZE);
  const uploadedParts: { ETag: string; PartNumber: number }[] = [];

  try {
    for (let partNumber = 1; partNumber <= totalParts; partNumber++) {
      const start = (partNumber - 1) * CHUNK_SIZE;
      const end = Math.min(start + CHUNK_SIZE, file.size);
      const chunk = file.slice(start, end);

      const { data: partData } = await api.post("/api/files/multipart/part-url", {
        key,
        uploadId,
        partNumber,
      });

      const uploadRes = await fetch(partData.url, {
        method: "PUT",
        body: chunk,
      });

      if (!uploadRes.ok) {
        throw new Error(`Part ${partNumber} upload failed with status ${uploadRes.status}`);
      }

      const etag = uploadRes.headers.get("ETag");
      if (!etag) {
        throw new Error(`Part ${partNumber} upload succeeded but no ETag returned`);
      }

      uploadedParts.push({ ETag: etag, PartNumber: partNumber });

      if (onProgress) {
        onProgress(Math.round((partNumber / totalParts) * 100));
      }
    }

    await api.post("/api/files/multipart/complete", {
      key,
      uploadId,
      parts: uploadedParts,
      fileId,
    });
  } catch (err) {
    await api.post("/api/files/multipart/abort", { key, uploadId, fileId }).catch(() => {});
    throw err;
  }
}