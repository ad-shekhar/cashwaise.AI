import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] px-4 text-center">
      <div className="rounded-full bg-muted px-3 py-1 text-xs font-mono font-semibold text-muted-foreground mb-4">
        ERROR 404
      </div>
      <h1 className="text-6xl font-bold gradient-title mb-3">404</h1>
      <h2 className="text-2xl font-semibold mb-3">Ledger Route Not Found</h2>
      <p className="text-muted-foreground max-w-md mb-8">
        The account or page you requested does not exist or you do not have
        permission to view it.
      </p>
      <div className="flex gap-3">
        <Link href="/dashboard">
          <Button>Go to Dashboard</Button>
        </Link>
        <Link href="/">
          <Button variant="outline">Return Home</Button>
        </Link>
      </div>
    </div>
  );
}
