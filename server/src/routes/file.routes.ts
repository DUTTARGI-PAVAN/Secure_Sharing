import { Router, Response } from "express";
import { PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";
import { s3Client, BUCKET_NAME } from "../lib/s3";
import { prisma } from "../lib/prisma";
import { authenticate, AuthRequest } from "../middleware/auth";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import {
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from "@aws-sdk/client-s3";
import { hasTeamPermission } from "../lib/permissions";

const router = Router();

// All routes below require a logged-in user
router.use(authenticate);

// 1. Request a pre-signed upload URL
router.post("/upload-url", async (req: AuthRequest, res: Response) => {
  try {
    const { fileName, fileType, fileSize, folderId, teamId } = req.body;

    if (!fileName || !fileType || !fileSize) {
      return res.status(400).json({ error: "fileName, fileType, fileSize required" });
    }

    if (teamId) {
      const canUpload = await hasTeamPermission(req.userId!, teamId, "upload");
      if (!canUpload) return res.status(403).json({ error: "No upload permission in this team" });
    }

    // Unique S3 key so files never collide, even with same name
    const key = `${req.userId}/${randomUUID()}-${fileName}`;

    const command = new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      ContentType: fileType,
    });

    // URL valid for 5 minutes — plenty for an upload to start
    const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });

    // Create the DB record now, so we can track it even if upload is still in progress
    const file = await prisma.file.create({
      data: {
        name: fileName,
        key,
        size: fileSize,
        mimeType: fileType,
        ownerId: req.userId!,
        folderId: folderId || null,
        teamId: teamId || null,
      },
    });

    res.json({ uploadUrl, fileId: file.id, key });
  } catch (err) {
    console.error("Upload URL error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// Initiate a multipart upload for a large file
router.post("/multipart/initiate", async (req: AuthRequest, res: Response) => {
  try {
    const { fileName, fileType, fileSize, folderId } = req.body;

    if (!fileName || !fileType || !fileSize) {
      return res.status(400).json({ error: "fileName, fileType, fileSize required" });
    }

    const key = `${req.userId}/${randomUUID()}-${fileName}`;

    const command = new CreateMultipartUploadCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      ContentType: fileType,
    });

    const result = await s3Client.send(command);

    // Create the DB record now (uploadedAt stays null until confirmed)
    const file = await prisma.file.create({
      data: {
        name: fileName,
        key,
        size: fileSize,
        mimeType: fileType,
        ownerId: req.userId!,
        folderId: folderId || null,
      },
    });

    res.json({
      uploadId: result.UploadId,
      key,
      fileId: file.id,
    });
  } catch (err) {
    console.error("Multipart initiate error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// Get a pre-signed URL to upload one specific part
router.post("/multipart/part-url", async (req: AuthRequest, res: Response) => {
  try {
    const { key, uploadId, partNumber } = req.body;

    if (!key || !uploadId || !partNumber) {
      return res.status(400).json({ error: "key, uploadId, partNumber required" });
    }

    const command = new UploadPartCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      UploadId: uploadId,
      PartNumber: partNumber,
    });

    const url = await getSignedUrl(s3Client, command, { expiresIn: 3600 });

    res.json({ url });
  } catch (err) {
    console.error("Multipart part-url error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// Complete the multipart upload once all parts are uploaded
router.post("/multipart/complete", async (req: AuthRequest, res: Response) => {
  try {
    const { key, uploadId, parts, fileId } = req.body;
    // parts = [{ ETag: "...", PartNumber: 1 }, { ETag: "...", PartNumber: 2 }, ...]

    if (!key || !uploadId || !parts || !fileId) {
      return res.status(400).json({ error: "key, uploadId, parts, fileId required" });
    }

    const command = new CompleteMultipartUploadCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      UploadId: uploadId,
      MultipartUpload: { Parts: parts },
    });

    await s3Client.send(command);

    const updated = await prisma.file.update({
      where: { id: fileId },
      data: { uploadedAt: new Date() },
    });

    res.json({ file: updated });
  } catch (err) {
    console.error("Multipart complete error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// Abort a multipart upload (cleanup on failure/cancel)
router.post("/multipart/abort", async (req: AuthRequest, res: Response) => {
  try {
    const { key, uploadId, fileId } = req.body;

    if (!key || !uploadId) {
      return res.status(400).json({ error: "key, uploadId required" });
    }

    const command = new AbortMultipartUploadCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      UploadId: uploadId,
    });

    await s3Client.send(command);

    // Clean up the DB record too, since the upload never completed
    if (fileId) {
      await prisma.file.delete({ where: { id: fileId } }).catch(() => {});
    }

    res.json({ message: "Upload aborted" });
  } catch (err) {
    console.error("Multipart abort error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});
// Confirm upload completed (called after successful S3 PUT)
router.patch("/:id/confirm", async (req: AuthRequest, res: Response) => {
  try {
    const fileId = String(req.params.id);

    const file = await prisma.file.findUnique({ where: { id: fileId } });

    if (!file) {
      return res.status(404).json({ error: "File not found" });
    }

    if (file.ownerId !== req.userId) {
      return res.status(403).json({ error: "Access denied" });
    }

    const updated = await prisma.file.update({
      where: { id: fileId },
      data: { uploadedAt: new Date() },
    });

    res.json({ file: updated });
  } catch (err) {
    console.error("Confirm upload error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// 2. List the logged-in user's files
router.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const folderId = req.query.folderId ? String(req.query.folderId) : null;
    const teamId = req.query.teamId ? String(req.query.teamId) : null;

    if (teamId) {
      const canView = await hasTeamPermission(req.userId!, teamId, "view");
      if (!canView) return res.status(403).json({ error: "Not a member of this team" });
    }

    const files = await prisma.file.findMany({
      where: teamId
        ? { teamId, folderId }
        : { ownerId: req.userId!, folderId, teamId: null },
      orderBy: { createdAt: "desc" },
    });
    res.json({ files });
  } catch (err) {
    console.error("List files error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// 3. Get a pre-signed download URL for a specific file
router.get("/:id/download-url", async (req: AuthRequest, res: Response) => {
    try {
        const fileId = String(req.params.id);
  
      const file = await prisma.file.findUnique({ where: { id: fileId } });
  
      if (!file) {
        return res.status(404).json({ error: "File not found" });
      }
  
      if (file.ownerId !== req.userId) {
        return res.status(403).json({ error: "Access denied" });
      }
  
      const command = new GetObjectCommand({ Bucket: BUCKET_NAME, Key: file.key });
      const downloadUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });
  
      res.json({ downloadUrl, fileName: file.name });
    } catch (err) {
      console.error("Download URL error:", err);
      res.status(500).json({ error: "Something went wrong" });
    }
  });

  // 4. Delete a file (removes from S3 and database)
router.delete("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const fileId = String(req.params.id);

    const file = await prisma.file.findUnique({ where: { id: fileId } });

    if (!file) {
      return res.status(404).json({ error: "File not found" });
    }

    if (file.teamId) {
      const canDelete = await hasTeamPermission(req.userId!, file.teamId, "delete");
      if (!canDelete) return res.status(403).json({ error: "Access denied" });
    } else if (file.ownerId !== req.userId) {
      return res.status(403).json({ error: "Access denied" });
    }

    // Delete from S3 first
    await s3Client.send(
      new DeleteObjectCommand({ Bucket: BUCKET_NAME, Key: file.key })
    );

    // Then delete the database record
    // Then delete the database record (ignore if already deleted by a concurrent request)
    await prisma.file.delete({ where: { id: fileId } }).catch((err: any) => {
      if (err.code !== "P2025") throw err; // re-throw anything that isn't "already deleted"
    });

    res.json({ message: "File deleted successfully" });
  } catch (err) {
    console.error("Delete file error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// 5. Rename a file
router.patch("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const fileId = String(req.params.id);
    const { name } = req.body;

    if (!name) {
      return res.status(400).json({ error: "name is required" });
    }

    const file = await prisma.file.findUnique({ where: { id: fileId } });

    if (!file) {
      return res.status(404).json({ error: "File not found" });
    }

    if (file.ownerId !== req.userId) {
      return res.status(403).json({ error: "Access denied" });
    }

    const updated = await prisma.file.update({
      where: { id: fileId },
      data: { name },
    });

    res.json({ file: updated });
  } catch (err) {
    console.error("Rename file error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

export default router;