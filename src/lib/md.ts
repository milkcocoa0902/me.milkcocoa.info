import {ArticleDetail} from "@/interface/article";
import {getAllArticles} from "./api";
import {articleLinks} from "./articleLinks.mjs";
import MarkdownIt from "markdown-it";
import { createHighlighterCore } from "shiki/core"
import { createOnigurumaEngine } from "@shikijs/engine-oniguruma"

import langKotlin from "shiki/langs/kotlin.mjs"
import langJson from "shiki/langs/json.mjs"
import langPython from "shiki/langs/python.mjs"
import langBash from "shiki/langs/bash.mjs"
import langToml from "shiki/langs/toml.mjs"
import langTsx from "shiki/langs/tsx.mjs"

import shikiWasm from "shiki/wasm"

import themeViteSse from "shiki/themes/vitesse-dark.mjs"


import { container } from "@mdit/plugin-container";
import {fetchOgMetadata, OgMetadata} from "@/lib/ogp";
import anchor from 'markdown-it-anchor'
import slugify from '@sindresorhus/slugify'

const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
}[character] ?? character))

const createHeadingSlug = (value: string): string => {
    const normalized = value.trim().normalize("NFKC");
    if (!normalized) {
        return "section";
    }

    const unicodeSlug = normalized
        .toLowerCase()
        .replace(/[\s　]+/g, "-")
        .replace(/[^\p{Letter}\p{Number}-]/gu, "")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");

    if (unicodeSlug) {
        return unicodeSlug;
    }

    const latinSlug = slugify(normalized);
    return latinSlug || "section";
}

const engine = await createOnigurumaEngine(shikiWasm)
const highlighter = await createHighlighterCore({
    themes: [themeViteSse],
    langs: [ langKotlin, langPython, langJson, langBash, langToml, langTsx],
    engine: engine
})

export const renderArticle = async (article: ArticleDetail): Promise<string> => {
    const resolve = articleLinks(await getAllArticles());
    const ogDataMap: Record<string, OgMetadata> = {};
    const isCardUrl = (url: string) => /^(?:https?:\/\/|\/articles\/)[^\s]+$/.test(url);
    const md = MarkdownIt({
        // Enable HTML tags in source
        html:         false,

        // Use '/' to close single tags (<br />).
        // This is only for full CommonMark compatibility.
        xhtmlOut:     false,

        // Convert '\n' in paragraphs into <br>
        breaks:       false,

        // CSS language prefix for fenced blocks. Can be
        // useful for external highlighters.
        langPrefix:   'language-',

        // Autoconvert URL-like text to links
        linkify:      false,

        // Enable some language-neutral replacement + quotes beautification
        // For the full list of replacements, see https://github.com/markdown-it/markdown-it/blob/master/lib/rules_core/replacements.mjs
        typographer:  false,

        // Double + single quotes replacement pairs, when typographer enabled,
        // and smartquotes on. Could be either a String or an Array.
        //
        // For example, you can use '«»„“' for Russian, '„“‚‘' for German,
        // and ['«\xA0', '\xA0»', '‹\xA0', '\xA0›'] for French (including nbsp).
        quotes: '“”‘’',

        // Highlighter function. Should return escaped HTML,
        // or '' if the source string is not changed and should be escaped externally.
        // If result starts with <pre... internal wrapper is skipped.
        highlight: function (str, lang, attrs): string {
            let filename = "";
            if (attrs.includes(":")) {
                const parts = attrs.split(":");
                filename = parts[1].trim();
            }

            let codeHtml = "";
            if (lang === "diff") {
                codeHtml = highlighter.codeToHtml(str, {
                    lang: "text",
                    theme: "vitesse-dark"
                });
            } else if (highlighter.getLoadedLanguages().includes(lang)) {
                codeHtml = highlighter.codeToHtml(str, {
                    lang: lang,
                    theme: "vitesse-dark"
                });
            } else {
                codeHtml = highlighter.codeToHtml(str, {
                    lang: "text",
                    theme: "vitesse-dark"
                });
            }

            if (filename) {
                return `<div class="code-block-container"><div class="code-block-filename bg-slate-700">${escapeHtml(filename)}</div>${codeHtml}</div>`;
            }
            return codeHtml;
        }
    })

    md.renderer.rules.link_open = (tokens, index, options, _env, self) => {
        const link = tokens[index];
        const local = resolve(link.attrGet("href") ?? "");
        if (local) link.attrSet("href", local.blog);
        return self.renderToken(tokens, index, options);
    };

    const defaultFence = md.renderer.rules.fence!;
    md.renderer.rules.fence = (tokens, index, options, env, self) => {
        const token = tokens[index];
        if (token.info.trim().split(/\s+/)[0] === "mermaid") {
            // Keep the source readable without JavaScript; the client enhances it to SVG.
            return `<div class="mermaid-diagram not-prose my-6 overflow-x-auto rounded-xl border border-slate-700/70 bg-slate-900/40 p-4" data-mermaid><pre><code>${escapeHtml(token.content)}</code></pre></div>\n`;
        }
        return defaultFence(tokens, index, options, env, self);
    };

    md.use(anchor, {
        level: [2, 3],
        slugify: createHeadingSlug,
    })
    .use((md) => {
        const defaultRender = md.renderer.rules.paragraph_open || ((tokens, idx, options, env, self) => {
            return self.renderToken(tokens, idx, options);
        });

        md.renderer.rules.paragraph_open = (tokens, idx, options, env, self) => {
            const nextToken = tokens[idx + 1];
            if (nextToken && nextToken.type === "inline") {
                const content = nextToken.content.trim();
                if (isCardUrl(content) && nextToken.children && nextToken.children.length === 1 && nextToken.children[0].type === "text") {
                    // この段落はURLのみで構成されている
                    // 次の次のトークンが paragraph_close であることを確認
                    if (tokens[idx + 2] && tokens[idx + 2].type === "paragraph_close") {
                        const url = content;
                        const og = ogDataMap[url];

                        tokens[idx].type = "link_card_open";
                        tokens[idx + 1].type = "link_card_inline";
                        tokens[idx + 2].type = "link_card_close";

                        if (og) {
                            const title = escapeHtml(og.title || url);
                            const description = escapeHtml(og.description || "");
                            const safeUrl = escapeHtml(resolve(url)?.blog ?? url);
                            const image = og.image ? `<div class="flex-none w-48 h-24 sm:w-64 sm:h-32 bg-slate-800/60"><img src="${escapeHtml(og.image)}" alt="${title}" width="256" height="128" loading="lazy" decoding="async" class="w-full h-full object-cover m-0!" /></div>` : "";
                            const siteName = og.siteName ? `<span class="text-xs text-slate-400">${escapeHtml(og.siteName)}</span>` : "";
                            const favicon = og.favicon ? `<img src="${escapeHtml(og.favicon)}" alt="" width="12" height="12" loading="lazy" decoding="async" class="w-3 h-3 inline-block mr-1 m-0!" />` : "";

                            return `
<div class="not-prose my-6">
  <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="flex rounded-2xl border border-slate-700/70 bg-slate-900/40 overflow-hidden no-underline! transition duration-200 hover:-translate-y-0.5 hover:border-slate-500/80 hover:shadow-lg hover:shadow-slate-950/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300">
    <div class="flex-1 p-4 flex flex-col justify-between min-w-0">
      <div class="min-w-0">
        <div class="text-base font-bold text-teal-300 truncate mb-1">${title}</div>
        <div class="text-sm text-slate-200 line-clamp-2 mb-2">${description}</div>
      </div>
      <div class="flex items-center min-w-0">
        ${favicon}
        ${siteName || `<span class="text-xs text-slate-400 truncate">${safeUrl}</span>`}
      </div>
    </div>
    ${image}
  </a>
</div><!--`;
                        }

                        const safeUrl = escapeHtml(resolve(url)?.blog ?? url);
                        return `<div class="not-prose my-4"><a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="text-cyan-300 hover:text-cyan-200 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300">${safeUrl}</a></div><!--`;
                    }
                }
            }
            return defaultRender(tokens, idx, options, env, self);
        };

        md.renderer.rules.link_card_inline = () => "";
        md.renderer.rules.link_card_close = () => "-->";
    })
        .use(container, {
            name: "message",
            openRenderer: (tokens, index, _options) => {
                const token = tokens[index];
                const info = token.info.trim().slice(7).trim(); // "message" の後ろを取得

                let style = "border-sky-400/50 bg-sky-500/10 text-sky-100";
                let title = "情報";

                if (info === "warning" || info.startsWith("warning ")) {
                    style = "border-amber-400/50 bg-amber-500/10 text-amber-100";
                    title = "注意";
                    const customTitle = info.slice(7).trim();
                    if (customTitle) title = escapeHtml(customTitle);
                } else if (info === "alert" || info.startsWith("alert ")) {
                    style = "border-rose-400/50 bg-rose-500/10 text-rose-100";
                    title = "警告";
                    const customTitle = info.slice(5).trim();
                    if (customTitle) title = escapeHtml(customTitle);
                } else {
                    if (info) title = escapeHtml(info);
                }

                return `<div class="mt-8 mb-4 rounded-xl border border-l-4 px-4 py-3 ${style}">\n<div class="mb-1 font-bold">${title}</div>\n`;
            },
        })
        .use(container, {
            name: "hint",
            openRenderer: (tokens, index, _options) => {
                const info = tokens[index].info.trim().slice(4).trim();
                return `<div class="my-4 p-4 bg-gray-100 border-l-4 border-gray-400 text-gray-700 rounded">\n<div class="font-bold mb-2">${escapeHtml(info || "Hint")}</div>\n`;
            }
        })
        .use(container, {
            name: "details",
            openRenderer: (tokens, index, _options) => {
                const info = tokens[index].info.trim().slice(7).trim();
                return `<details class="my-4 rounded-2xl border border-slate-700/70 bg-slate-900/40 overflow-hidden group">
<summary class="p-4 cursor-pointer font-bold list-none flex items-center justify-between text-teal-200 hover:bg-slate-800/40 transition-colors">
  <span>${escapeHtml(info || "Details")}</span>
  <svg aria-hidden="true" class="w-5 h-5 text-slate-300 transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
  </svg>
</summary>
<div class="p-4 border-t border-slate-700/70 text-slate-100">`;
            },
            closeRenderer: () => `</div></details>\n`
        });


    const env = {};
    const tokens = md.parse(article.content, env);
    const urls = [...new Set(tokens.flatMap((token, index) => {
        if (token.type !== "inline" || tokens[index - 1]?.type !== "paragraph_open"
            || token.children?.length !== 1 || token.children[0].type !== "text") return [];
        const url = token.content.trim();
        return isCardUrl(url) && (!url.startsWith("/") || resolve(url)) ? [url] : [];
    }))];
    if (urls.length > 0) {
        // 並行数を制限してフェッチ（一度に5つまで）
        const CONCURRENCY = 5;
        for (let i = 0; i < urls.length; i += CONCURRENCY) {
            const chunk = urls.slice(i, i + CONCURRENCY);
            const ogResults = await Promise.all(chunk.map(url => {
                const local = resolve(url)?.article;
                return local
                    ? {url, title: local.title, description: local.description, siteName: "me.milkcocoa.info"}
                    : fetchOgMetadata(url);
            }));
            ogResults.forEach(data => {
                ogDataMap[data.url] = data;
            });
        }
    }


    return md.renderer.render(tokens, md.options, env);
}
