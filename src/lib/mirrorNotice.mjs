import {blogBase} from "./articleLinks.mjs";

const formatter = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "long", day: "numeric",
});

export function mirrorNotice(slug, data) {
    const date = data.written_at ?? data.date;
    if (!date || !Number.isFinite(new Date(date).getTime())) {
        throw new Error(`${slug}: written_at または date を確認してください`);
    }
    return [
        ":::message",
        `この記事は[個人ブログに掲載している記事](${blogBase}${slug})のミラーです。`,
        "",
        `**初稿執筆日：${formatter.format(new Date(date))}**`,
        "",
        "記事内の情報は執筆時点のものです。",
        "",
        "個人ブログの記法に従っているため、Zennでは表示が崩れることがあります。その場合は、上記リンクから個人ブログをご覧ください。",
        ":::",
    ].join("\n");
}

export function stripMirrorNotice(content) {
    // Only remove the generated notice at the start, leaving other message blocks intact.
    return content.replace(/^(?:[ \t]*\r?\n)*:::message\r?\nこの記事は\[個人ブログに掲載している記事\]\(https:\/\/me\.milkcocoa\.info\/articles\/[\w.-]+\)のミラーです。\r?\n\r?\n\*\*初稿執筆日：\d+年\d+月\d+日\*\*\r?\n\r?\n記事内の情報は執筆時点のものです。\r?\n(?:\r?\n個人ブログの記法に従っているため、Zennでは表示が崩れることがあります。その場合は、上記リンクから個人ブログをご覧ください。\r?\n)?:::(?:\r?\n|$)/, "");
}
