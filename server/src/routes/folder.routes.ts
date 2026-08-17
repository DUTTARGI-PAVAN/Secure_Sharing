import { Router, Response } from "express";
import { prisma } from "../lib/prisma";
import { authenticate, AuthRequest } from "../middleware/auth";
import { hasTeamPermission } from "../lib/permissions";

const router = Router();

router.use(authenticate);

// Create a folder
router.post("/", async (req: AuthRequest, res: Response) => {
  try {
    const { name, parentId, teamId } = req.body;

    if (teamId) {
      const canUpload = await hasTeamPermission(req.userId!, teamId, "upload");
      if (!canUpload) return res.status(403).json({ error: "No permission in this team" });
    }

    if (!name) {
      return res.status(400).json({ error: "name is required" });
    }

    // If a parentId is given, confirm it belongs to this user
    if (parentId) {
      const parent = await prisma.folder.findUnique({ where: { id: parentId } });
      if (!parent || parent.ownerId !== req.userId) {
        return res.status(403).json({ error: "Invalid parent folder" });
      }
    }

    const folder = await prisma.folder.create({
      data: {
        name,
        ownerId: req.userId!,
        parentId: parentId || null,
        teamId: teamId || null,
      },
    });

    res.status(201).json({ folder });
  } catch (err) {
    console.error("Create folder error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// List contents of a folder (or root if no folderId given)
// Returns both subfolders and files inside it
router.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const folderId = req.query.folderId ? String(req.query.folderId) : null;
    const teamId = req.query.teamId ? String(req.query.teamId) : null;

    if (teamId) {
      const canView = await hasTeamPermission(req.userId!, teamId, "view");
      if (!canView) return res.status(403).json({ error: "Not a member of this team" });
    }

    const [folders, files] = await Promise.all([
      prisma.folder.findMany({
        where: teamId
          ? { teamId, parentId: folderId }
          : { ownerId: req.userId!, parentId: folderId, teamId: null },
        orderBy: { name: "asc" },
      }),
      prisma.file.findMany({
        where: teamId
          ? { teamId, folderId }
          : { ownerId: req.userId!, folderId, teamId: null },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    res.json({ folders, files });
  } catch (err) {
    console.error("List folder contents error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// Rename a folder
router.patch("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const folderId = String(req.params.id);
    const { name } = req.body;

    if (!name) {
      return res.status(400).json({ error: "name is required" });
    }

    const folder = await prisma.folder.findUnique({ where: { id: folderId } });
    if (!folder) return res.status(404).json({ error: "Folder not found" });
    if (folder.ownerId !== req.userId) return res.status(403).json({ error: "Access denied" });

    const updated = await prisma.folder.update({
      where: { id: folderId },
      data: { name },
    });

    res.json({ folder: updated });
  } catch (err) {
    console.error("Rename folder error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// Delete a folder (subfolders cascade-delete; files inside move to root)
router.delete("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const folderId = String(req.params.id);

    const folder = await prisma.folder.findUnique({ where: { id: folderId } });
    if (!folder) return res.status(404).json({ error: "Folder not found" });
    if (folder.ownerId !== req.userId) return res.status(403).json({ error: "Access denied" });

    await prisma.folder.delete({ where: { id: folderId } });

    res.json({ message: "Folder deleted" });
  } catch (err) {
    console.error("Delete folder error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// Move a file into a folder (or to root if folderId is null)
router.patch("/move-file/:fileId", async (req: AuthRequest, res: Response) => {
  try {
    const fileId = String(req.params.fileId);
    const { folderId } = req.body; // can be null for "move to root"

    const file = await prisma.file.findUnique({ where: { id: fileId } });
    if (!file) return res.status(404).json({ error: "File not found" });
    if (file.ownerId !== req.userId) return res.status(403).json({ error: "Access denied" });

    if (folderId) {
      const folder = await prisma.folder.findUnique({ where: { id: folderId } });
      if (!folder || folder.ownerId !== req.userId) {
        return res.status(403).json({ error: "Invalid target folder" });
      }
    }

    const updated = await prisma.file.update({
      where: { id: fileId },
      data: { folderId: folderId || null },
    });

    res.json({ file: updated });
  } catch (err) {
    console.error("Move file error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

export default router;