/* Shown instantly while a screen loads, so taps feel immediate */
export function ScreenSkeleton({ rows = 4, header = true }: { rows?: number; header?: boolean }) {
  return (
    <main className="pb-28 pt-4" aria-busy="true" aria-label="Loading">
      {header && <div className="mx-1 h-7 w-40 animate-pulse rounded-full bg-ink/10" />}
      <div className="mt-5 h-36 animate-pulse rounded-[28px] bg-white/70" />
      <div className="mt-4 space-y-3">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="h-20 animate-pulse rounded-[24px] bg-white/60" />
        ))}
      </div>
    </main>
  );
}
