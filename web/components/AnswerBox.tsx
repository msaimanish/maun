import { useState } from "react";

const LONGEST = 300; // the server cuts answers here too

type Props = {
  onAnswer: (text: string) => void;
  busy: boolean;
  onSpeak?: () => void;
  /** The browser is asking about the microphone. The player may ignore it, so they can still type. */
  asking?: boolean;
};

/** For typing an answer. It's sent with the button or the Enter key. */
export function AnswerBox({ onAnswer, busy, onSpeak, asking = false }: Props) {
  const [text, setText] = useState("");
  const ready = text.trim() !== "" && !busy;
  const send = () => { if (ready) onAnswer(text.trim()); };
  return (
    <form className="answer" onSubmit={e => { e.preventDefault(); send(); }}>
      <label htmlFor="answer">Say why. Any language is fine.</label>
      <textarea
        id="answer" rows={2} maxLength={LONGEST} autoFocus value={text} readOnly={busy} onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          // While someone picks a Hindi or Telugu word, Enter chooses the word instead.
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          send();
        }}
      />
      <button type="submit" className="done" disabled={!ready}>Answer</button>
      {onSpeak && <button type="button" className="again" onClick={onSpeak} disabled={busy || asking}>{asking ? "Allow the microphone, or type" : "Speak instead"}</button>}
    </form>
  );
}

/** In the last riddle, without a microphone, this box is a trap. The first letter counts as speaking. */
export function TemptingBox({ onTyped }: { onTyped: () => void }) {
  return (
    <form className="answer" onSubmit={e => e.preventDefault()}>
      <label htmlFor="tempting">Your answer</label>
      <textarea id="tempting" rows={2} value="" onChange={e => { if (e.target.value.trim()) onTyped(); }} />
    </form>
  );
}
