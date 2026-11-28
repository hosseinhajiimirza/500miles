"use client";

import { useState } from "react";
import { Check, Pencil, Printer, Share2 } from "lucide-react";

export function PlanActions() {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({
          title: "برنامهٔ سفر من | ۵۰۰ مایل",
          text: "برنامهٔ سفر آخر هفتهٔ من به گیلان",
          url,
        });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="no-print flex flex-wrap gap-2">
      <a href="#edit" className="btn-ghost !px-4 !py-2.5 text-[0.78rem]">
        <Pencil size={15} aria-hidden="true" />
        ویرایش
      </a>
      <button
        type="button"
        onClick={() => window.print()}
        className="btn-ghost !px-4 !py-2.5 text-[0.78rem]"
      >
        <Printer size={15} aria-hidden="true" />
        چاپ / PDF
      </button>
      <button
        type="button"
        onClick={share}
        className="btn-ghost !px-4 !py-2.5 text-[0.78rem]"
      >
        {copied ? <Check size={15} aria-hidden="true" /> : <Share2 size={15} aria-hidden="true" />}
        {copied ? "لینک کپی شد" : "اشتراک‌گذاری"}
      </button>
    </div>
  );
}
