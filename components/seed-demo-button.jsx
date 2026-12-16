"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Database, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { seedTransactions } from "@/actions/seed";

export function SeedDemoButton({ variant = "outline", size = "sm", label = "Load Demo Portfolio" }) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSeed = async () => {
    setLoading(true);
    try {
      const res = await seedTransactions();
      if (res?.success) {
        toast.success(res.message || "Demo portfolio loaded");
        router.refresh();
      } else {
        toast.error(res?.error || "Failed to load demo data");
      }
    } catch (error) {
      toast.error(error?.message || "Failed to load demo data");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleSeed}
      disabled={loading}
      className="gap-1.5"
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Database className="h-3.5 w-3.5" />
      )}
      {loading ? "Seeding..." : label}
    </Button>
  );
}
