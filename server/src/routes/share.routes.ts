import { Router, Request, Response } from "express";
import bcrypt from "bcryptjs";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { s3Client, BUCKET_NAME } from "../lib/s3";
import { prisma } from "../lib/prisma";
import { authenticate, AuthRequest } from "../middleware/auth";
import { sendShareNotificationEmail } from "../lib/email";

const router = Router();

// ---- AUTHENTICATED ROUTES (owner creates/manages share links) ----

// Create a share link for a file
router.get("/files/:fileId/share", authenticate, async (req: AuthRequest, res: Response) => {
    try {
      const fileId = String(req.params.fileId);
    const { password, expiresInHours, maxDownloads, isPublic } = req.body;

    const file = await prisma.file.findUnique({ where: { id: fileId } });

    if (!file) return res.status(404).json({ error: "File not found" });
    if (file.ownerId !== req.userId) return res.status(403).json({ error: "Access denied" });

    const hashedPassword = password ? await bcrypt.hash(password, 10) : null;
    const expiresAt = expiresInHours
      ? new Date(Date.now() + expiresInHours * 60 * 60 * 1000)
      : null;

    const shareLink = await prisma.shareLink.create({
      data: {
        fileId,
        password: hashedPassword,
        expiresAt,
        maxDownloads: maxDownloads || null,
        isPublic: isPublic !== undefined ? isPublic : true,
      },
    });
    console.log("Share link created:", shareLink);
    
    res.status(201).json({
      shareLink: {
        id: shareLink.id,
        token: shareLink.token,
        url: `${process.env.CLIENT_URL}/share/${shareLink.token}`,
        hasPassword: !!hashedPassword,
        expiresAt: shareLink.expiresAt,
        maxDownloads: shareLink.maxDownloads,
      },
    });
  } catch (err) {
    console.error("Create share link error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// List all share links for a file
router.post("/files/:fileId/share", authenticate, async (req: AuthRequest, res: Response) => {
    try {
      const fileId = String(req.params.fileId);
      const { password, expiresInHours, maxDownloads, isPublic, recipientEmail } = req.body;
  
      const file = await prisma.file.findUnique({ where: { id: fileId } });
  
      if (!file) return res.status(404).json({ error: "File not found" });
      if (file.ownerId !== req.userId) return res.status(403).json({ error: "Access denied" });
  
      const hashedPassword = password ? await bcrypt.hash(password, 10) : null;
      const expiresAt = expiresInHours
        ? new Date(Date.now() + expiresInHours * 60 * 60 * 1000)
        : null;
  
      const shareLink = await prisma.shareLink.create({
        data: {
          fileId,
          password: hashedPassword,
          expiresAt,
          maxDownloads: maxDownloads || null,
          isPublic: isPublic !== undefined ? isPublic : true,
        },
      });
  
      const shareUrl = `${process.env.CLIENT_URL}/share/${shareLink.token}`;

    // If a recipient email was provided, notify them (fire-and-forget)
    if (recipientEmail) {
      sendShareNotificationEmail(recipientEmail, file.name, shareUrl, !!hashedPassword);
    }

    res.status(201).json({
      shareLink: {
        id: shareLink.id,
        token: shareLink.token,
        url: shareUrl,
        hasPassword: !!hashedPassword,
        expiresAt: shareLink.expiresAt,
        maxDownloads: shareLink.maxDownloads,
      },
    });
    } catch (err) {
      console.error("Create share link error:", err);
      res.status(500).json({ error: "Something went wrong" });
    }
  });
// Revoke (delete) a share link
router.delete("/share/:linkId", authenticate, async (req: AuthRequest, res: Response) => {
    try {
      const linkId = String(req.params.linkId);

    const link = await prisma.shareLink.findUnique({
      where: { id: linkId },
      include: { file: true },
    });

    if (!link) return res.status(404).json({ error: "Share link not found" });
    if (link.file.ownerId !== req.userId) return res.status(403).json({ error: "Access denied" });

    await prisma.shareLink.delete({ where: { id: linkId } });

    res.json({ message: "Share link revoked" });
  } catch (err) {
    console.error("Revoke share link error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// ---- PUBLIC ROUTES (anyone with the link uses these) ----

// Get share link info (checks expiration, whether password is needed) — no password required to view metadata
router.get("/public/share/:token", async (req: Request, res: Response) => {
    try {
      const token = String(req.params.token);

    const link = await prisma.shareLink.findUnique({
      where: { token },
      include: { file: true },
    });

    if (!link) return res.status(404).json({ error: "Share link not found" });

    if (link.expiresAt && link.expiresAt < new Date()) {
      return res.status(410).json({ error: "This share link has expired" });
    }

    if (link.maxDownloads && link.downloadCount >= link.maxDownloads) {
      return res.status(410).json({ error: "This share link has reached its download limit" });
    }

    res.json({
      fileName: link.file.name,
      fileSize: link.file.size,
      requiresPassword: !!link.password,
    });
  } catch (err) {
    console.error("Get share link error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// Actually download via share link (verifies password if set)
router.post("/public/share/:token/download", async (req: Request, res: Response) => {
    try {
      const token = String(req.params.token);
      const { password } = req.body;

    const link = await prisma.shareLink.findUnique({
      where: { token },
      include: { file: true },
    });

    if (!link) return res.status(404).json({ error: "Share link not found" });

    if (link.expiresAt && link.expiresAt < new Date()) {
      return res.status(410).json({ error: "This share link has expired" });
    }

    if (link.maxDownloads && link.downloadCount >= link.maxDownloads) {
      return res.status(410).json({ error: "This share link has reached its download limit" });
    }

    if (link.password) {
      if (!password) return res.status(401).json({ error: "Password required" });
      const isValid = await bcrypt.compare(password, link.password);
      if (!isValid) return res.status(401).json({ error: "Incorrect password" });
    }

    const command = new GetObjectCommand({ Bucket: BUCKET_NAME, Key: link.file.key });
    const downloadUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });

    // Increment download count
    await prisma.shareLink.update({
      where: { id: link.id },
      data: { downloadCount: { increment: 1 } },
    });

    res.json({ downloadUrl, fileName: link.file.name });
  } catch (err) {
    console.error("Share download error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

export default router;