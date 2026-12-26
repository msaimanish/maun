import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { AnswerBox } from "../components/AnswerBox";

const box = (props: Partial<Parameters<typeof AnswerBox>[0]>) =>
  renderToStaticMarkup(createElement(AnswerBox, { onAnswer() {}, onSpeak() {}, busy: false, ...props }));

test("the player can still type while the browser asks about the microphone", () => {
  const html = box({ asking: true });
  expect(html).not.toMatch(/readonly/i);
  expect(html).toMatch(/<button[^>]*disabled[^>]*>Allow the microphone, or type</);
});
test("nothing can be typed while he weighs an answer", () => {
  expect(box({ busy: true })).toMatch(/readonly/i);
  expect(box({})).toContain("Speak instead");
});
