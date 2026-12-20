import init, { transform, WasmParserOptions } from "@ox-content/wasm";
import Prism from "prismjs";
import "prismjs/components/prism-markup-templating";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-jsx";
import "prismjs/components/prism-tsx";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-json";
import "prismjs/components/prism-yaml";
import "prismjs/components/prism-diff";
import "prismjs/components/prism-scss";
import "prismjs/components/prism-markdown";
import "prismjs/components/prism-python";
import "prismjs/components/prism-go";
import "prismjs/components/prism-rust";
import "prismjs/components/prism-swift";
import "prismjs/components/prism-sql";
import "prismjs/components/prism-graphql";
import "prismjs/components/prism-docker";
import "prismjs/components/prism-django";
import {
  postprocessMarkdown,
  prepareMarkdownSource,
} from "../../lib/markdownCompat.mjs";

const escapeHtml = (value: string) =>
  value.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);

const ALIASES: Record<string, string> = { njk: "jinja2", nunjucks: "jinja2" };

const grammarFor = (language: string) => {
  if (language.startsWith("diff-")) return Prism.languages.diff;
  return Prism.languages[ALIASES[language] ?? language];
};

// Mirrors @11ty/eleventy-plugin-syntaxhighlight's markdown highlighter so the
// preview produces the same markup as the published page (including leaving
// unknown languages unescaped, as the plugin does).
const highlight = (code: string, info: string) => {
  if (!info) return "";
  const language = info.split("/")[0];
  let html = code;
  if (language !== "text") {
    const grammar = grammarFor(language);
    if (grammar) html = Prism.highlight(code, grammar, language);
  }
  let lines = html.split("\n");
  if (lines[lines.length - 1] === "") lines = lines.slice(0, -1);
  const cls = ` class="language-${language}"`;
  return `<pre${cls}><code${cls}>${lines.join("\n")}</code></pre>`;
};

let ready: Promise<void> | undefined;

const loadWasm = async () => {
  await init({
    module_or_path: new URL("./ox_content_wasm_bg.wasm", import.meta.url),
  });
};

export const initMarkdown = () => {
  ready ??= loadWasm();
  return ready;
};

const parserOptions = () => {
  const options = new WasmParserOptions();
  options.gfm = true;
  options.footnotes = false;
  options.taskLists = false;
  options.strikethrough = true;
  options.tables = true;
  options.autolinks = false;
  options.autolinkUrls = false;
  options.linkTargetBlank = false;
  options.tocMaxDepth = 3;
  return options;
};

// Keep in sync with lib/renderMarkdown.mjs.
export const renderMarkdown = async (body: string) => {
  await initMarkdown();
  const result = transform(prepareMarkdownSource(body), parserOptions()) as {
    html: string;
    errors?: string[];
  };
  if (result.errors?.length) throw new Error(result.errors.join("\n"));
  return postprocessMarkdown(result.html, highlight);
};

export { escapeHtml };
