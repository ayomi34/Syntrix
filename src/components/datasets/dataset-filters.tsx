"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { DATASET_CATEGORIES } from "@/lib/constants";

export function DatasetFilters({ sources }: { sources: string[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [q, setQ] = React.useState(searchParams.get("q") ?? "");

  function apply(next: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(next)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    params.delete("page");
    router.push(`/datasets?${params.toString()}`);
  }

  return (
    <form
      className="mb-6 grid gap-3 md:grid-cols-[1.5fr_1fr_1fr_1fr_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        apply({ q });
      }}
    >
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          aria-label="Search datasets"
          placeholder="Search datasets, sources, topics..."
          className="pl-9"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <Select
        aria-label="Filter by category"
        placeholder="All categories"
        value={searchParams.get("category") ?? ""}
        onChange={(e) => apply({ category: e.target.value })}
      >
        {DATASET_CATEGORIES.map((category) => (
          <option key={category.key} value={category.key}>
            {category.letter} · {category.label}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Filter by source"
        placeholder="All sources"
        value={searchParams.get("source") ?? ""}
        onChange={(e) => apply({ source: e.target.value })}
      >
        {sources.map((source) => (
          <option key={source} value={source}>
            {source}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Sort datasets"
        value={searchParams.get("sort") ?? "recent"}
        onChange={(e) => apply({ sort: e.target.value })}
      >
        <option value="recent">Recently added</option>
        <option value="downloads">Most downloaded</option>
      </Select>
      <Button type="submit" variant="outline">
        Apply
      </Button>
    </form>
  );
}
