import { Router, Response } from "express";
import { prisma } from "../lib/prisma";
import { authenticate, AuthRequest } from "../middleware/auth";
import { hasTeamPermission } from "../lib/permissions";

const router = Router();
router.use(authenticate);

// Create a team (creator becomes OWNER)
router.post("/", async (req: AuthRequest, res: Response) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: "name is required" });

    const team = await prisma.team.create({
      data: {
        name,
        members: {
          create: { userId: req.userId!, role: "OWNER" },
        },
      },
    });

    res.status(201).json({ team });
  } catch (err) {
    console.error("Create team error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// List teams the current user belongs to
router.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const memberships = await prisma.teamMember.findMany({
      where: { userId: req.userId! },
      include: { team: true },
    });

    res.json({
      teams: memberships.map((m: typeof memberships[number]) => ({
        id: m.team.id,
        name: m.team.name,
        role: m.role,
      })),
    });
  } catch (err) {
    console.error("List teams error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// List members of a team
router.get("/:teamId/members", async (req: AuthRequest, res: Response) => {
  try {
    const teamId = String(req.params.teamId);

    const isMember = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: req.userId! } },
    });
    if (!isMember) return res.status(403).json({ error: "Not a member of this team" });

    const members = await prisma.teamMember.findMany({
      where: { teamId },
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    res.json({ members });
  } catch (err) {
    console.error("List members error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// Invite a member by email (must already have an account)
router.post("/:teamId/members", async (req: AuthRequest, res: Response) => {
  try {
    const teamId = String(req.params.teamId);
    const { email, role } = req.body;

    const canManage = await hasTeamPermission(req.userId!, teamId, "manageMembers");
    if (!canManage) return res.status(403).json({ error: "Access denied" });

    const targetUser = await prisma.user.findUnique({ where: { email } });
    if (!targetUser) return res.status(404).json({ error: "No user found with that email" });

    const existing = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: targetUser.id } },
    });
    if (existing) return res.status(409).json({ error: "User is already a team member" });

    const member = await prisma.teamMember.create({
      data: {
        teamId,
        userId: targetUser.id,
        role: role || "VIEWER",
      },
    });

    res.status(201).json({ member });
  } catch (err) {
    console.error("Add member error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// Change a member's role
router.patch("/:teamId/members/:memberId", async (req: AuthRequest, res: Response) => {
  try {
    const teamId = String(req.params.teamId);
    const memberId = String(req.params.memberId);
    const { role } = req.body;

    const canManage = await hasTeamPermission(req.userId!, teamId, "manageMembers");
    if (!canManage) return res.status(403).json({ error: "Access denied" });

    const updated = await prisma.teamMember.update({
      where: { id: memberId },
      data: { role },
    });

    res.json({ member: updated });
  } catch (err) {
    console.error("Update member role error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

// Remove a member
router.delete("/:teamId/members/:memberId", async (req: AuthRequest, res: Response) => {
  try {
    const teamId = String(req.params.teamId);
    const memberId = String(req.params.memberId);

    const canManage = await hasTeamPermission(req.userId!, teamId, "manageMembers");
    if (!canManage) return res.status(403).json({ error: "Access denied" });

    await prisma.teamMember.delete({ where: { id: memberId } });

    res.json({ message: "Member removed" });
  } catch (err) {
    console.error("Remove member error:", err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

export default router;