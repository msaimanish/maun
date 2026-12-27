import { createElement, createRef, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";

// Another name, so a credit with the name typed in by hand would fail.
vi.mock("../lib/brand", async load => {
  const real = await load<typeof import("../lib/brand")>();
  const MAKER = { name: "Someone Else", link: "https://example.com/else" };
  return { ...real, MAKER, SIGNATURE: real.SIGNATURE.replace(real.MAKER.name, MAKER.name), CARD_LINE: real.CARD_LINE.replace(real.MAKER.name, MAKER.name) };
});
vi.mock("next/font/google", () => ({ Mukta: () => ({}), Tiro_Devanagari_Hindi: () => ({}), Tiro_Telugu: () => ({}), Yatra_One: () => ({}) }));

const html = (element: ReactElement) => renderToStaticMarkup(element);

test("every credit takes the name from one place", async () => {
  const { About } = await import("../components/About");
  const { Ending } = await import("../components/Ending");
  const { Loading } = await import("../components/Loading");
  const { Opening } = await import("../components/Opening");
  const { QuickEnding } = await import("../components/Quick");
  const nothing = () => {};
  const places = {
    gate: html(createElement(Loading, { share: 1, entered: false, onEnter: nothing })),
    menu: html(createElement(Opening, { gone: false, onChoose: nothing, onLook: nothing, onMove: nothing })),
    about: html(createElement(About, { box: createRef<HTMLDialogElement>(), onClose: nothing })),
    ending: html(createElement(Ending, { title: "", choices: [], language: "hi", keep: null, onHome: nothing })),
    quick: html(createElement(QuickEnding, { words: null, own: false, language: "hi", keep: null, onFull: nothing })),
  };
  for (const [place, page] of Object.entries(places)) {
    expect(page, place).toContain("Someone Else");
    expect(page, place).not.toContain("Manish");
  }
  expect(places.menu).toContain('href="https://example.com/else"');
  // The notes about voices and saving are on the About page, so the menu stays clean.
  expect(places.menu).not.toContain("AI-generated");
  expect(places.about).toContain("AI-generated");
  // The nights come first and the help second, in the order the arrow keys follow.
  expect(places.menu.match(/data-item="\w+"/g)).toEqual(["begin", "quick", "second", "settings", "about"].map(item => `data-item="${item}"`));
  expect(places.menu.indexOf("nights")).toBeLessThan(places.menu.indexOf("help"));
});

test("the page's details name the maker", async () => {
  const { metadata } = await import("../app/layout");
  expect(metadata).toMatchObject({ authors: [{ name: "Someone Else" }], creator: "Someone Else" });
});

test("the card is signed, on one line that fits", async () => {
  const { CARD_LINE, MAKER, SITE } = await vi.importActual<typeof import("../lib/brand")>("../lib/brand");
  expect(CARD_LINE).toContain(`A game by ${MAKER.name}`);
  expect(CARD_LINE).toContain(SITE);
  expect(CARD_LINE.length).toBeLessThan(56); // 640 pixels at 23 a letter's height, about 11 wide
});
