import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-10 text-center">
      <h1 className="font-display text-5xl font-black italic tracking-tight">Fumbled.</h1>
      <p className="mx-auto mt-3 max-w-sm text-muted">
        This page doesn’t exist. Neither does a fair trade in this league. Check the link, or head back somewhere real.
      </p>
      <div className="mt-6 flex justify-center gap-3">
        <Link href="/" className="inline-flex min-h-11 items-center rounded-full bg-ink px-6 text-sm font-semibold text-paper">
          Standings
        </Link>
        <Link href="/picks" className="inline-flex min-h-11 items-center rounded-full border border-rule bg-card px-6 text-sm font-semibold">
          Pick Board
        </Link>
      </div>
    </div>
  );
}
