import { db, withDbRetry } from "./prisma.js";

export const WORKSPACE_ROLE_RANK = {
  VIEWER: 1,
  EDITOR: 2,
  OWNER: 3,
};

export function hasRequiredWorkspaceRole(memberRole, minRole = "VIEWER") {
  const actual = WORKSPACE_ROLE_RANK[memberRole] || 0;
  const required = WORKSPACE_ROLE_RANK[minRole] || 1;
  return actual > 0 && actual >= required;
}

/**
 * Ensures every user seamlessly has a default PERSONAL workspace as OWNER
 * without disrupting existing single-player flows.
 */
export async function ensurePersonalWorkspace(userId) {
  const existing = await withDbRetry(() =>
    db.workspaceMember.findFirst({
      where: {
        userId,
        workspace: { type: "PERSONAL" },
      },
      include: { workspace: true },
    })
  );

  if (existing?.workspace) {
    return existing.workspace;
  }

  return await withDbRetry(() =>
    db.$transaction(async (tx) => {
      const workspace = await tx.workspace.create({
        data: {
          name: "Personal",
          type: "PERSONAL",
          ownerId: userId,
          members: {
            create: {
              userId,
              role: "OWNER",
            },
          },
        },
      });
      return workspace;
    })
  );
}

/**
 * Strictly enforces WorkspaceMember RBAC before any shared read or mutation.
 */
export async function requireWorkspaceAccess({
  userId,
  workspaceId,
  minRole = "VIEWER",
}) {
  if (!userId || !workspaceId) {
    throw new Error("Workspace access denied.");
  }

  const membership = await withDbRetry(() =>
    db.workspaceMember.findUnique({
      where: {
        workspaceId_userId: { workspaceId, userId },
      },
      include: { workspace: true },
    })
  );

  if (!membership || !hasRequiredWorkspaceRole(membership.role, minRole)) {
    throw new Error(
      `Insufficient workspace permissions (${minRole} role required).`
    );
  }

  return membership;
}
