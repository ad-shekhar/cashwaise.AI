import { auth } from "@clerk/nextjs/server";
import { db, withDbRetry } from "./prisma";
import { checkUser } from "./checkUser";

/**
 * Authorizes an incoming Server Action or Route Handler and returns both
 * the Clerk userId and the synchronized PostgreSQL User record.
 * Automatically provisions the DB user if Clerk session exists but DB sync hasn't run.
 */
export async function requireAuthUser() {
  const { userId } = await auth();
  if (!userId) {
    throw new Error("Unauthorized: Please sign in to continue.");
  }

  let user = await withDbRetry(() =>
    db.user.findUnique({
      where: { clerkUserId: userId },
    })
  );

  if (!user) {
    user = await checkUser();
  }

  if (!user) {
    throw new Error("Unable to resolve user profile. Please re-authenticate.");
  }

  return { clerkUserId: userId, user };
}
