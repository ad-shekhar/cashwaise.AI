import { currentUser } from "@clerk/nextjs/server";
import { db, withDbRetry } from "./prisma";

function resolvePrimaryEmail(clerkUser) {
  if (!clerkUser?.emailAddresses?.length) return null;
  const primary = clerkUser.emailAddresses.find(
    (entry) => entry.id === clerkUser.primaryEmailAddressId
  );
  return primary?.emailAddress || clerkUser.emailAddresses[0]?.emailAddress || null;
}

function resolveDisplayName(clerkUser, email) {
  const fullName = [clerkUser.firstName, clerkUser.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  if (fullName) return fullName;
  if (clerkUser.username) return clerkUser.username;
  if (email) return email.split("@")[0];
  return "CashWise Member";
}

/**
 * Synchronizes the currently signed-in Clerk user with PostgreSQL.
 * Handles missing profile fields, email changes, email reconciliation,
 * and static-prerender contexts gracefully.
 */
export const checkUser = async () => {
  if (!process.env.CLERK_SECRET_KEY || !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return null;
  }

  let clerkUser;
  try {
    clerkUser = await currentUser();
  } catch (error) {
    if (error?.digest === "DYNAMIC_SERVER_USAGE") {
      return null;
    }
    console.warn("[Clerk] Failed to fetch currentUser:", error?.message);
    return null;
  }

  if (!clerkUser) {
    return null;
  }

  const email = resolvePrimaryEmail(clerkUser);
  if (!email) {
    console.warn("[Clerk] User missing primary email:", clerkUser.id);
    return null;
  }

  const name = resolveDisplayName(clerkUser, email);

  try {
    return await withDbRetry(async () => {
      const existingByClerk = await db.user.findUnique({
        where: { clerkUserId: clerkUser.id },
      });

      if (existingByClerk) {
        if (
          existingByClerk.name !== name ||
          existingByClerk.imageUrl !== clerkUser.imageUrl ||
          existingByClerk.email !== email
        ) {
          return await db.user.update({
            where: { id: existingByClerk.id },
            data: {
              name,
              imageUrl: clerkUser.imageUrl,
              email,
            },
          });
        }
        return existingByClerk;
      }

      const existingByEmail = await db.user.findUnique({
        where: { email },
      });

      if (existingByEmail) {
        return await db.user.update({
          where: { id: existingByEmail.id },
          data: {
            clerkUserId: clerkUser.id,
            name,
            imageUrl: clerkUser.imageUrl,
          },
        });
      }

      return await db.user.create({
        data: {
          clerkUserId: clerkUser.id,
          name,
          imageUrl: clerkUser.imageUrl,
          email,
        },
      });
    });
  } catch (error) {
    console.error("[checkUser] Failed to sync user to DB:", error?.message);
    return null;
  }
};
