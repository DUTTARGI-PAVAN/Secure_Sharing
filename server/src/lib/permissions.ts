import { prisma } from "./prisma";

export type Action = "view" | "upload" | "rename" | "delete" | "manageShare" | "manageMembers";

const rolePermissions: Record<string, Action[]> = {
  VIEWER: ["view"],
  EDITOR: ["view", "upload", "rename"],
  ADMIN: ["view", "upload", "rename", "delete", "manageShare"],
  OWNER: ["view", "upload", "rename", "delete", "manageShare", "manageMembers"],
};

// Check if a user has permission to perform an action within a team
export async function hasTeamPermission(
    userId: string,
    teamId: string,
    action: Action
  ): Promise<boolean> {
    const member = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId } },
    });
  
    if (!member) return false;
  
    const permissions = rolePermissions[member.role] || [];
    return permissions.includes(action);
  }

// Get a user's role in a team (or null if not a member)
export async function getTeamRole(userId: string, teamId: string) {
  const member = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId } },
  });
  return member?.role || null;
}