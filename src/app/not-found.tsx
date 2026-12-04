import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50">
        <SearchX className="h-7 w-7 text-emerald-600" />
      </div>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight text-slate-900">
        Page not found
      </h1>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">
        The page you are looking for does not exist, is still awaiting moderation, or
        has moved. Check the address or head back to the platform.
      </p>
      <div className="mt-6 flex gap-3">
        <Button asChild>
          <Link href="/">Go to homepage</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/datasets">Browse datasets</Link>
        </Button>
      </div>
    </div>
  );
}
