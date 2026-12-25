export function Disclaimer() {
  return (
    <aside className="mb-5 flex items-start gap-3 rounded-lg border border-yellow/25 bg-yellow/5 px-3 py-3 sm:px-4">
      <span aria-hidden className="hidden text-base leading-5 text-yellow sm:block">⚠</span>
      <p className="font-mono text-[11px] leading-relaxed text-[#A8A8A8]">
        <strong className="text-yellow"><span aria-hidden className="sm:hidden">⚠ </span>A higher overall rating does not mean a better DJ.</strong>{" "}
        These scores measure <span className="text-text">presence, reach, and cultural impact</span> across
        multiple axes — not skill, taste, or artistry. An artist with a 78 OVR operating in an underground
        niche may be more influential within their scene than a 90 OVR with mainstream crossover. Scene
        Authority attempts to capture peer respect and underground credibility, but no number can fully
        represent what makes an artist matter. This is a starting point for conversation, not the final word.
        If you disagree with a score — good. That&apos;s the point.
      </p>
    </aside>
  );
}
