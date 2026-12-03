"use client";

import * as React from "react";
import { Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CodeEditor({
  value,
  onChange,
  language,
  height = 300,
  readOnly = false,
}: {
  value: string;
  onChange?: (value: string) => void;
  language: "python" | "sql";
  height?: number;
  readOnly?: boolean;
}) {
  const [copied, setCopied] = React.useState(false);
  const lines = Math.max(8, value.split("\n").length);

  async function copy() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="overflow-hidden rounded-lg border border-slate-300 bg-slate-950">
      <div className="flex items-center justify-between border-b border-slate-800 px-3 py-1.5">
        <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">{language}</span>
        <Button variant="ghost" size="sm" onClick={() => void copy()} className="h-6 gap-1 px-2 text-slate-300 hover:bg-slate-800 hover:text-white">
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          <span className="text-[11px]">{copied ? "Copied" : "Copy"}</span>
        </Button>
      </div>
      <div className="flex" style={{ height }}>
        <pre aria-hidden className="select-none overflow-hidden border-r border-slate-800 px-2 py-3 text-right font-mono text-[12px] leading-5 text-slate-600">
          {Array.from({ length: lines }, (_, index) => index + 1).join("\n")}
        </pre>
        <textarea
          value={value}
          readOnly={readOnly}
          onChange={(event) => onChange?.(event.target.value)}
          spellCheck={false}
          className="h-full w-full resize-none bg-slate-950 px-3 py-3 font-mono text-[12px] leading-5 text-emerald-50 outline-none placeholder:text-slate-600"
          placeholder={language === "python" ? "# Python code — read your dataset with pd.read_csv(\"dataset.csv\")" : "-- Read-only SQL over table dataset"}
        />
      </div>
    </div>
  );
}
