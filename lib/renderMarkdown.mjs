import { createRequire } from "node:module";
import { transform } from "@ox-content/napi";
import { postprocessMarkdown, prepareMarkdownSource } from "./markdownCompat.mjs";

const require = createRequire(import.meta.url);
const Prism = require("prismjs");
const PrismLoader = require("@11ty/eleventy-plugin-syntaxhighlight/src/PrismLoader.js");

// Same fence markup as @11ty/eleventy-plugin-syntaxhighlight.
const highlight = (code, info) => {
  if (!info) return "";
  let language = info.split("/")[0];
  let html = code;
  if (language !== "text") {
    const grammar = PrismLoader(language);
    if (grammar) html = Prism.highlight(code, grammar, language);
  }
  let lines = html.split("\n");
  if (lines[lines.length - 1] === "") lines = lines.slice(0, -1);
  const cls = ` class="language-${language}"`;
  return `<pre${cls}><code${cls}>${lines.join("\n")}</code></pre>`;
};

const options = {
  gfm: true,
  frontmatter: false,
  tocMaxDepth: 3,
  footnotes: false,
  taskLists: false,
  strikethrough: true,
  tables: true,
  autolinks: false,
  autolinkUrls: false,
  linkTargetBlank: false,
  cjkEmphasis: false,
};

export const renderMarkdown = (source) => {
  const result = transform(prepareMarkdownSource(source), options);
  if (result.errors?.length) {
    throw new Error(result.errors.join("\n"));
  }
  return postprocessMarkdown(result.html, highlight);
};

export const markdownLibrary = {
  render: (source) => renderMarkdown(source),
};
