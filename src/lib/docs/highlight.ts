import { createHighlighter, type Highlighter, type ThemeRegistration } from "shiki";

interface Palette {
  text: string;
  /** Comments and punctuation. */
  quiet: string;
  keyword: string;
  string: string;
  number: string;
  fn: string;
  tag: string;
  type: string;
}

/** Stand-in colors, one per kind of token. `highlight` swaps them for classes, and globals.css holds the real colors. */
const KINDS: Palette = { text: "#000001", quiet: "#000002", keyword: "#000003", string: "#000004", number: "#000005", fn: "#000006", tag: "#000007", type: "#000008" };

const CLASSES: Record<string, string> = {
  [KINDS.quiet]: "tq",
  [KINDS.keyword]: "tk",
  [KINDS.string]: "ts",
  [KINDS.number]: "tn",
  [KINDS.fn]: "tf",
  [KINDS.tag]: "tg",
  [KINDS.type]: "ty",
};

/** A quiet theme tuned to the site palette. */
function makeTheme(name: string, p: Palette): ThemeRegistration {
  return {
    name,
    type: "light",
    colors: { "editor.background": "#00000000", "editor.foreground": p.text },
    tokenColors: [
      { settings: { foreground: p.text } },
      { scope: ["comment", "punctuation.definition.comment"], settings: { foreground: p.quiet, fontStyle: "italic" } },
      { scope: ["punctuation", "meta.brace", "keyword.operator", "meta.jsx.children"], settings: { foreground: p.quiet } },
      {
        scope: ["keyword", "storage", "storage.type", "storage.modifier", "keyword.control", "keyword.operator.new", "keyword.operator.expression", "variable.language"],
        settings: { foreground: p.keyword },
      },
      { scope: ["string", "string.quoted", "string.template", "punctuation.definition.string"], settings: { foreground: p.string } },
      { scope: ["constant.numeric", "constant.language", "constant.character", "support.constant"], settings: { foreground: p.number } },
      { scope: ["entity.name.function", "support.function", "meta.function-call entity.name.function"], settings: { foreground: p.fn } },
      { scope: ["entity.name.tag", "support.class.component", "entity.name.tag.tsx"], settings: { foreground: p.tag } },
      { scope: ["entity.other.attribute-name"], settings: { foreground: p.type } },
      { scope: ["entity.name.type", "support.type", "entity.name.class", "support.class", "entity.other.inherited-class"], settings: { foreground: p.type } },
      { scope: ["variable.parameter", "variable.other.readwrite", "variable.other.object"], settings: { foreground: p.text } },
      { scope: ["meta.object-literal.key", "variable.other.property", "support.type.property-name"], settings: { foreground: p.text } },
      { scope: ["source.css support.type.property-name", "support.type.property-name.css"], settings: { foreground: p.type } },
      { scope: ["source.css variable", "variable.css", "variable.argument.css"], settings: { foreground: p.fn } },
      { scope: ["source.shell entity.name.command", "support.function.builtin.shell"], settings: { foreground: p.fn } },
    ],
  };
}

const theme = makeTheme("hantui", KINDS);

export type CodeLanguage = "tsx" | "ts" | "bash" | "css" | "json";

let highlighter: Promise<Highlighter> | undefined;

/**
 * Highlights code with short classes instead of inline colors: a long file has thousands of tokens, and two
 * colors on each more than doubled the page. Plain text needs no element at all.
 */
export async function highlight(code: string, lang: CodeLanguage = "tsx") {
  highlighter ??= createHighlighter({ themes: [theme], langs: ["tsx", "ts", "bash", "css", "json"] });
  const html = (await highlighter).codeToHtml(code.trimEnd(), { lang, theme: "hantui" });
  return html
    .replace(/<pre class="shiki hantui" style="[^"]*"/, '<pre class="shiki"')
    .replace(new RegExp(`<span style="color:${KINDS.text}">([^<]*)</span>`, "g"), "$1")
    .replace(/<span style="color:(#\d{6})(;font-style:italic)?">/g, (_, color: string, italic?: string) => `<span class="${CLASSES[color] ?? ""}${italic ? " ti" : ""}">`);
}
