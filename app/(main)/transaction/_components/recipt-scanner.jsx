"use client";

import { useRef, useState } from "react";
import { Camera, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { scanReceipt } from "@/actions/transaction";

export function ReceiptScanner({ onScanComplete }) {
  const fileInputRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [lastScanMeta, setLastScanMeta] = useState(null);

  const handleReceiptScan = async (file) => {
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Receipt image must be smaller than 5MB.");
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await scanReceipt(formData);
      if (!response?.success || !response?.data) {
        toast.error(response?.error || "Could not parse receipt image.");
        return;
      }

      setLastScanMeta(response.data);
      onScanComplete(response.data);
      toast.success(
        `Extracted ${response.data.merchantName || "receipt"} (${Math.round(
          (response.data.confidence || 0.85) * 100
        )}% confidence)`
      );
    } catch (error) {
      toast.error(error?.message || "Failed to scan receipt");
    } finally {
      setLoading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  return (
    <div className="rounded-xl border border-dashed border-blue-500/40 bg-blue-500/5 p-4 space-y-3">
      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        capture="environment"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleReceiptScan(file);
        }}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-blue-600" />
            <span className="text-sm font-semibold">
              AI Receipt &amp; UPI Slip Scanner
            </span>
            <Badge variant="secondary" className="text-[10px]">
              Gemini Vision
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Upload JPG, PNG, or WebP (max 5MB) to auto-fill amount, merchant,
            date, and inflation category.
          </p>
        </div>

        <Button
          type="button"
          className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:opacity-95 text-white shrink-0 gap-2"
          onClick={() => fileInputRef.current?.click()}
          disabled={loading}
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Extracting OCR...
            </>
          ) : (
            <>
              <Camera className="h-4 w-4" />
              Scan Receipt
            </>
          )}
        </Button>
      </div>

      {lastScanMeta && (
        <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 pt-1">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>
            Parsed via {lastScanMeta.modelUsed} • Merchant:{" "}
            <strong>{lastScanMeta.merchantName}</strong>
          </span>
        </div>
      )}
    </div>
  );
}
