/** The end of Quick Play: his last words to them, and a way into the full tale. */
export function QuickEnding({ words, own, onFull }: { words: { hi: string; en: string } | null; own: boolean; onFull: () => void }) {
  return (
    <div className="ending">
      <h1>{own ? "He used your own answer" : "He wants more from you"}</h1>
      {words && (
        <blockquote>
          <p className="hindi" lang="hi">{words.hi}</p>
          <p className="english">{words.en}</p>
        </blockquote>
      )}
      <p className="premise">In the full tale you can answer him back, and he&apos;ll do his best to break your silence.</p>
      <button type="button" className="done" onClick={onFull}>Play the full tale</button>
    </div>
  );
}
