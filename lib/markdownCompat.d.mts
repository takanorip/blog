export function prepareMarkdownSource(source: string): string;

export function postprocessMarkdown(
  html: string,
  highlight: (code: string, info: string) => string,
): string;

export function escapeHtml(value: string): string;
