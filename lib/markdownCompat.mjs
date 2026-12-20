// Post-process OxContent HTML so published articles keep the markdown-it markup
// the blog already ships: markdown-it-anchor IDs, the [[toc]] details block,
// breaks: true, linkify, lazy images, and Prism fences.

import { LinkifyIt } from "linkify-it";
import * as mdurl from "mdurl";
import punycode from "punycode.js";

const linkify = new LinkifyIt();
const TOC_PLACEHOLDER = "OXTOCPLACEHOLDER";
const RECODE_HOSTNAME_FOR = ["http:", "https:", "mailto:"];

const normalizeLink = (url) => {
  const parsed = mdurl.parse(url, true);
  if (parsed.hostname) {
    if (!parsed.protocol || RECODE_HOSTNAME_FOR.includes(parsed.protocol)) {
      try {
        parsed.hostname = punycode.toASCII(parsed.hostname);
      } catch {}
    }
  }
  if (parsed.auth) parsed.auth = mdurl.encode(parsed.auth);
  if (parsed.hostname) parsed.hostname = mdurl.encode(parsed.hostname);
  if (parsed.pathname) parsed.pathname = mdurl.encode(parsed.pathname);
  if (parsed.search) parsed.search = mdurl.encode(parsed.search);
  if (parsed.hash) parsed.hash = mdurl.encode(parsed.hash);
  return mdurl.format(parsed);
};

const normalizeLinkText = (url) => {
  const parsed = mdurl.parse(url, true);
  if (parsed.hostname) {
    if (!parsed.protocol || RECODE_HOSTNAME_FOR.includes(parsed.protocol)) {
      try {
        parsed.hostname = punycode.toUnicode(parsed.hostname);
      } catch {}
    }
  }
  return mdurl.decode(mdurl.format(parsed), mdurl.decode.defaultChars + "%");
};

const escapeHtml = (value) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const decodeEntities = (value) =>
  value
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

const slugify = (value) =>
  encodeURIComponent(String(value).trim().toLowerCase().replace(/\s+/g, "-"));

const textContent = (html) => decodeEntities(html.replace(/<[^>]+>/g, ""));

export const prepareMarkdownSource = (source) =>
  source.replace(/^[ \t]*\[\[toc\]\][ \t]*$/gim, TOC_PLACEHOLDER);

const parseAttrs = (source) => {
  const attrs = [];
  const re =
    /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = re.exec(source))) {
    attrs.push([match[1], match[2] ?? match[3] ?? match[4] ?? ""]);
  }
  return attrs;
};

const serializeAttrs = (attrs) =>
  attrs.map(([name, value]) => `${name}="${value}"`).join(" ");

const rewriteOpenTags = (html, tag, rewrite) =>
  html.replace(new RegExp(`<${tag}\\b([^>]*)>`, "gi"), (full, raw) => {
    const next = rewrite(parseAttrs(raw));
    return next ?? full;
  });

const uniqueSlug = (slug, used) => {
  let candidate = slug;
  let index = 1;
  while (used.has(candidate)) {
    candidate = `${slug}-${index}`;
    index += 1;
  }
  used.set(candidate, true);
  return candidate;
};

const renderTocList = (headings) => {
  const renderFrom = (start, currentLevel) => {
    const items = [];
    let index = start;
    let level = currentLevel;
    while (index < headings.length) {
      const heading = headings[index];
      if (level == null) level = heading.level;
      if (heading.level > level) {
        const nested = renderFrom(index, heading.level);
        if (items.length) {
          items[items.length - 1] = items[items.length - 1].replace(
            /<\/li>$/,
            `${nested.html}</li>`,
          );
        } else {
          items.push(nested.html);
        }
        index = nested.index;
        continue;
      }
      if (heading.level < level) break;
      items.push(
        `<li><a href="#${heading.tocSlug}">${escapeHtml(heading.tocText)}</a></li>`,
      );
      index += 1;
    }
    return { index, html: `<ul>${items.join("")}</ul>` };
  };
  if (!headings.length) return "<ul></ul>";
  return renderFrom(0, null).html;
};

const walkHtml = (html, onText, onTag) => {
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)\b[^>]*>/g;
  let out = "";
  let index = 0;
  const stack = [];
  let match;
  while ((match = tagRe.exec(html))) {
    out += onText(html.slice(index, match.index), stack, match[0]);
    const tag = match[1].toLowerCase();
    const closing = match[0].startsWith("</");
    const selfClosing =
      /\/>$/.test(match[0]) || tag === "br" || tag === "img" || tag === "hr";
    out += onTag ? onTag(match[0]) : match[0];
    if (!closing && !selfClosing) stack.push(tag);
    if (closing) {
      const last = stack.lastIndexOf(tag);
      if (last !== -1) stack.length = last;
    }
    index = match.index + match[0].length;
  }
  out += onText(html.slice(index), stack, "");
  return out;
};

const linkifyText = (html) =>
  walkHtml(html, (text, stack) => {
    if (!text || stack.includes("a") || stack.includes("code") || stack.includes("pre")) {
      return text;
    }
    const matches = linkify.match(decodeEntities(text));
    if (!matches) return text;
    // Match against decoded text, then rebuild from the original only when the
    // original had no entities. Posts use raw URLs, so decode/encode is stable.
    const decoded = decodeEntities(text);
    let out = "";
    let cursor = 0;
    for (const match of matches) {
      out += escapeHtml(decoded.slice(cursor, match.index));
      const href = escapeHtml(normalizeLink(match.url));
      let urlText = match.text;
      if (!match.schema) urlText = normalizeLinkText(`http://${urlText}`).replace(/^http:\/\//, "");
      else if (match.schema === "mailto:" && !/^mailto:/i.test(urlText)) {
        urlText = normalizeLinkText(`mailto:${urlText}`).replace(/^mailto:/, "");
      } else urlText = normalizeLinkText(urlText);
      out += `<a href="${href}">${escapeHtml(urlText)}</a>`;
      cursor = match.lastIndex;
    }
    out += escapeHtml(decoded.slice(cursor));
    return out;
  });

const applySoftBreaksTracked = (html) => {
  const breakable = new Set(["p", "li", "h1", "h2", "h3", "h4", "h5", "h6", "td", "th"]);
  const raw = new Set(["pre", "code", "script", "style", "textarea"]);
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)\b[^>]*>/g;
  let out = "";
  let index = 0;
  const stack = [];
  let prevBr = false;
  let match;
  const convert = (text, nextTag) => {
    const parent = stack[stack.length - 1];
    if (!parent || stack.some((tag) => raw.has(tag)) || !breakable.has(parent) || !text.includes("\n")) {
      return text;
    }
    let source = text;
    let prefix = "";
    if (prevBr && source.startsWith("\n")) {
      prefix = "\n";
      source = source.slice(1);
    }
    return (
      prefix +
      source.replace(/\n/g, (newline, offset) => {
        const after = source.slice(offset + 1);
        if (after === "" && /^<\/(?:p|li|h[1-6]|td|th)>/.test(nextTag)) return newline;
        if (/^\s*$/.test(after) && /^<(?:ul|ol|p|pre|blockquote|table|h[1-6]|div|details|hr)\b/.test(nextTag)) {
          return newline;
        }
        return "<br>\n";
      })
    );
  };
  while ((match = tagRe.exec(html))) {
    out += convert(html.slice(index, match.index), match[0]);
    const tag = match[1].toLowerCase();
    const closing = match[0].startsWith("</");
    const selfClosing =
      /\/>$/.test(match[0]) || tag === "br" || tag === "img" || tag === "hr";
    out += match[0];
    prevBr = tag === "br";
    if (!closing && !selfClosing) stack.push(tag);
    if (closing) {
      const last = stack.lastIndexOf(tag);
      if (last !== -1) stack.length = last;
    }
    index = match.index + match[0].length;
  }
  out += convert(html.slice(index), "");
  return out;
};

export const postprocessMarkdown = (html, highlight) => {
  html = html.replace(
    /<pre><code(?: class="language-([^"]*)")?>([\s\S]*?)<\/code><\/pre>/g,
    (full, lang, encoded) => {
      if (!lang) return full;
      const highlighted = highlight(decodeEntities(encoded), lang);
      return highlighted || full;
    },
  );

  html = html.replace(/<del>/g, "<s>").replace(/<\/del>/g, "</s>");
  html = html.replace(/&#39;/g, "'").replace(/&#34;/g, "&quot;");

  const used = new Map();
  const headings = [];
  html = html.replace(/<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>/g, (_, level, _attrs, inner) => {
    const tocText = textContent(inner);
    const tocSlug = slugify(tocText);
    const id = uniqueSlug(tocSlug, used);
    headings.push({ level: Number(level), tocText, tocSlug, id });
    return `<h${level} id="${id}" tabindex="-1">${inner}</h${level}>`;
  });

  const tocHeadings = headings.filter((heading) => heading.level <= 3);
  const toc = `<p><details class="table-of-contents"><summary class="toc-container-header">TOC</summary>${renderTocList(tocHeadings)}</details></p>`;
  html = html.replace(/<nav class="ox-toc"[\s\S]*?<\/nav>\n?/g, "");
  html = html.replace(new RegExp(`<p>${TOC_PLACEHOLDER}</p>\\n?`, "g"), `${toc}\n`);
  html = html.replaceAll(TOC_PLACEHOLDER, toc);

  html = rewriteOpenTags(html, "img", (attrs) => {
    if (!attrs.some(([name]) => name === "loading")) attrs.push(["loading", "lazy"]);
    return `<img ${serializeAttrs(attrs)}>`;
  });

  html = linkifyText(html);

  html = rewriteOpenTags(html, "a", (attrs) => {
    const href = attrs.find(([name]) => name === "href")?.[1] ?? "";
    if (!href || href.startsWith("#")) return null;
    const ordered = [];
    const hrefAttr = attrs.find(([name]) => name === "href");
    const titleAttr = attrs.find(([name]) => name === "title");
    if (hrefAttr) ordered.push(hrefAttr);
    if (titleAttr) ordered.push(titleAttr);
    for (const attr of attrs) {
      if (attr[0] === "href" || attr[0] === "title" || attr[0] === "target" || attr[0] === "rel") continue;
      ordered.push(attr);
    }
    ordered.push(["target", "_blank"], ["rel", "noopener noreferrer"]);
    return `<a ${serializeAttrs(ordered)}>`;
  });

  return applySoftBreaksTracked(html);
};

export { escapeHtml };
