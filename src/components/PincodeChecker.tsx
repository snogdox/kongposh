"use client";

import { CheckCircle2, MapPin, XCircle } from "lucide-react";
import { useState } from "react";
import { checkPincodeServiceability, formatINR } from "@/lib/format";
import type { PincodeServiceability } from "@/lib/types";

export function PincodeChecker({
  orderTotalPaise = 0,
  compact = false,
}: {
  orderTotalPaise?: number;
  compact?: boolean;
}) {
  const [pincode, setPincode] = useState("");
  const [result, setResult] = useState<PincodeServiceability | null>(null);

  const handleCheck = (e: React.FormEvent) => {
    e.preventDefault();
    setResult(checkPincodeServiceability(pincode, orderTotalPaise));
  };

  return (
    <div
      className={`border border-outline rounded-xs bg-surface-container/60 ${
        compact ? "p-3" : "p-4"
      }`}
    >
      <div className="flex items-center gap-2 mb-2">
        <MapPin className="w-4 h-4 text-primary" />
        <p className="font-label text-xs uppercase tracking-wider text-on-surface font-semibold">
          Check Pincode Delivery &amp; COD
        </p>
      </div>
      <form onSubmit={handleCheck} className="flex gap-2">
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          value={pincode}
          onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
          placeholder="Enter 6-digit pincode (e.g. 190001 or 110001)"
          className="flex-1 bg-surface border border-outline px-3 py-2 rounded-xs font-body text-xs text-on-surface focus:outline-none focus:border-on-surface tabular-nums"
        />
        <button
          type="submit"
          className="bg-walnut-deep text-on-walnut-deep px-4 py-2 rounded-xs font-label text-xs uppercase tracking-wider hover:bg-walnut-deep/90 transition-colors cursor-pointer"
        >
          Check
        </button>
      </form>

      {result && (
        <div className="mt-3 pt-2.5 border-t border-outline text-xs font-body">
          {!result.valid ? (
            <p className="text-error flex items-center gap-1.5">
              <XCircle className="w-4 h-4 shrink-0" />
              Please enter a valid 6-digit Indian pincode.
            </p>
          ) : !result.serviceable ? (
            <p className="text-error flex items-start gap-1.5">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{result.advisory}</span>
            </p>
          ) : (
            <div className="flex flex-col gap-1 text-on-surface">
              <p className="flex items-center gap-1.5 font-medium text-tertiary">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {result.regionLabel} • Est. {result.estimatedDays}
              </p>
              <p className="text-on-surface-variant">
                Shipping:{" "}
                <strong>
                  {result.shippingPaise === 0
                    ? "Complimentary"
                    : formatINR(result.shippingPaise)}
                </strong>{" "}
                • COD:{" "}
                <strong>
                  {result.codAvailable ? "Available (OTP verified)" : "Prepaid only"}
                </strong>
              </p>
              {result.advisory && (
                <p className="text-on-surface-variant italic">
                  {result.advisory}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
