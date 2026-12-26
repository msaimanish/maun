import { MIC_FACTS } from "./About";

/** The browser is asking for the microphone. Nobody gets stuck here: they can always go on without one. */
export function Asking({ onSkip }: { onSkip: () => void }) {
  return (
    <section className="asking" aria-labelledby="asking-title">
      <h2 id="asking-title" role="status">Allow the microphone</h2>
      <p>Your browser is asking. Betaal needs it to know when you break your silence, and to hear your answers.</p>
      <p>{MIC_FACTS}</p>
      <button type="button" onClick={onSkip}>Play without it</button>
    </section>
  );
}
