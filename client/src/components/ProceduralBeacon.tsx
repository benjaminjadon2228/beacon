export function ProceduralBeacon({ active = true }: { active?: boolean }) {
  return (
    <div className="relative flex h-8 w-8 items-center justify-center" aria-hidden="true">
      <svg viewBox="0 0 32 32" className="h-8 w-8">
        <circle
          cx="16"
          cy="16"
          r="13"
          fill="none"
          stroke={active ? "rgba(16, 185, 129, 0.2)" : "rgba(239, 68, 68, 0.25)"}
          strokeWidth="1"
        />
        <circle
          cx="16"
          cy="16"
          r="8"
          fill="none"
          stroke={active ? "rgba(16, 185, 129, 0.4)" : "rgba(239, 68, 68, 0.4)"}
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <circle
          cx="16"
          cy="16"
          r="3"
          fill={active ? "#10B981" : "#EF4444"}
        />
      </svg>
      {active && (
        <span className="absolute h-2.5 w-2.5 rounded-full bg-emerald-400/50 animate-ping" />
      )}
    </div>
  );
}
