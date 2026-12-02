"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { COUNTRIES, NIGERIA, NIGERIAN_STATES } from "@/lib/constants";

export function PeopleFilters() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [q, setQ] = React.useState(searchParams.get("q") ?? "");
  const country = searchParams.get("country") ?? "";

  function apply(next: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(next)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    params.delete("page");
    router.push(`/people?${params.toString()}`);
  }

  return (
    <form
      className="mb-6 grid gap-3 md:grid-cols-[1.5fr_1fr_1fr_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        apply({ q });
      }}
    >
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          aria-label="Search people"
          placeholder="Search by name, username or institution..."
          className="pl-9"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <Select
        aria-label="Filter by country"
        placeholder="All countries"
        value={country}
        onChange={(e) => apply({ country: e.target.value, state: "" })}
      >
        {COUNTRIES.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Filter by state"
        placeholder="All states"
        value={searchParams.get("state") ?? ""}
        onChange={(e) => apply({ state: e.target.value })}
        disabled={country !== NIGERIA && country !== ""}
      >
        {NIGERIAN_STATES.map((state) => (
          <option key={state} value={state}>
            {state}
          </option>
        ))}
      </Select>
      <Button type="submit" variant="outline">
        Apply
      </Button>
    </form>
  );
}
