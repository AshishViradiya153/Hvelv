"use client";

export type NavSource = "click" | "history" | "popstate" | "manual" | "auto";

type NavApi = {
  start: (source: NavSource) => void;
  done: (source: NavSource) => void;
};

let api: NavApi | null = null;

export function bindNav(next: NavApi | null) {
  api = next;
}

/** Start progress for loads that do not change the URL. */
export function startNav() {
  api?.start("manual");
}

/** Finish only a session started by `startNav`; never kill an in-flight page navigation's bar. */
export function finishNav() {
  api?.done("manual");
}
