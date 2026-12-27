const TOTAL = 3;

/** The fire itself. Only the whole picture moves, never the shapes in it, so the browser can animate it while the page is busy. */
export const Fire = () => (
  <svg className="flame" viewBox="0 0 60 80" aria-hidden="true">
    <path fill="var(--ember)" d="M30 4 C35 22 50 32 50 52 C50 66 41 75 30 75 C19 75 10 66 10 52 C10 40 18 36 20 24 C25 28 28 20 30 4Z" />
    <path fill="var(--flame)" d="M31 26 C34 38 43 44 43 57 C43 67 37 73 30 73 C23 73 17 67 17 57 C17 48 24 46 25 38 C28 40 30 35 31 26Z" />
    <path fill="var(--core)" d="M30 48 C32 54 36 57 36 63 C36 69 33 72 30 72 C27 72 24 69 24 63 C24 58 29 55 30 48Z" />
  </svg>
);

/** The torches light the page, so losing one makes everything darker. They shiver when a voice starts. */
export function Torches({ lit, stirred = false }: { lit: number; stirred?: boolean }) {
  return (
    <div className="torches" data-stirred={stirred} role="img" aria-label={`${lit} of ${TOTAL} torches burning`}>
      {Array.from({ length: TOTAL }, (_, i) => (
        <div key={i} className="torch" data-lit={i < lit}>
          <div className="glow" />
          <svg className="wood" viewBox="0 0 60 150" aria-hidden="true">
            <path className="smoke" d="M30 62 C22 50 38 42 30 28 C24 18 34 12 31 2" />
            <path className="stake" d="M21 72 H39 L36 88 H34 L32 150 H28 L26 88 H24Z" />
          </svg>
          <div className="flames"><Fire /></div>
        </div>
      ))}
    </div>
  );
}
