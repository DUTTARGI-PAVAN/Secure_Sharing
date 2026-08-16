import { Router, Response } from "express";
import { PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";
import { s3Client, BUCKET_NAME } from "../lib/s3";
import { prisma } from "../lib/prisma";
import { authenticate, AuthRequest } from "../middleware/auth";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";

const router = Router();

// All routes below require a logged-in user
router.use(authenticate);

// 1. Request a pre-signed upload URL
router.post("/upload-url", async (req: AuthRequest, res: Response) => {
  try {
    const { fileName, fileType, fileSize } = req.body;

    if (!fileName || !fileType || !fileSize) {
      return res.status(400).json({ error: "fileName, fileType, fileSize required" });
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
      },
    });

    res.json({ uploadUrl, fileId: file.id, key });
  } catch (err) {
    console.error("Upload URL error:", err);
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
    const files = await prisma.file.findMany({
      where: { ownerId: req.userId! },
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

    if (file.ownerId !== req.userId) {
      return res.status(403).json({ error: "Access denied" });
    }

    // Delete from S3 first
    await s3Client.send(
      new DeleteObjectCommand({ Bucket: BUCKET_NAME, Key: file.key })
    );

    // Then delete the database record
    await prisma.file.delete({ where: { id: fileId } });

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