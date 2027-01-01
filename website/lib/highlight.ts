import 'server-only';

import { createHighlighterCore, type HighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';

let highlighterPromise: Promise<HighlighterCore> | null = null;

function getHighlighter(): Promise<HighlighterCore> {
  highlighterPromise ??= createHighlighterCore({
    themes: [import('shiki/themes/github-light-default.mjs'), import('shiki/themes/github-dark-default.mjs')],
    langs: [import('shiki/langs/bash.mjs')],
    engine: createJavaScriptRegexEngine(),
  });
  return highlighterPromise;
}

/** `text` is Shiki's built-in plain-text language: no grammar is loaded for it. */
export type HighlightLanguage = 'bash' | 'text';

export async function highlight(code: string, lang: HighlightLanguage = 'bash'): Promise<string> {
  const highlighter = await getHighlighter();
  return highlighter.codeToHtml(code, {
    lang,
    themes: { light: 'github-light-default', dark: 'github-dark-default' },
    defaultColor: false,
  });
}
