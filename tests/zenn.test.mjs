import assert from "node:assert/strict";
import {mkdtempSync, rmSync, symlinkSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import test from "node:test";
import {build} from "esbuild";
import {stripMirrorNotice} from "../src/lib/mirrorNotice.mjs";
import {updateNotice} from "../scripts/sync-zenn.mjs";
import {articleLinks, blogBase, zennBase} from "../src/lib/articleLinks.mjs";

function temp(t) {
    const dir = mkdtempSync(join(tmpdir(), "zenn-test-"));
    t.after(() => rmSync(dir, {recursive: true, force: true}));
    return dir;
}

test("公開記事に日本時間の初稿日を付け、個人ブログでは通常のメッセージを残す", () => {
    const header = "---\npublished: true\ndate: '2026-10-30T16:00:00Z'\n---\n";
    const body = "\n:::message\n注意事項\n:::\n本文\n";
    const slug = "k8s-upgrade-notes";
    const first = updateNotice(header + body, slug);
    assert.equal(updateNotice(first, slug), first);
    assert.match(first, /初稿執筆日：2026年10月31日/);
    assert.match(first, /個人ブログの記法に従っているため、Zennでは表示が崩れることがあります。/);
    assert.ok(first.includes(`${blogBase}k8s-upgrade)`));
    assert.equal(stripMirrorNotice(first.slice(header.length)), body);
    assert.equal(stripMirrorNotice(body), body);
    const legacy = first.replace(/\n\n個人ブログの記法に従っているため、[^\n]+/, "");
    assert.equal(stripMirrorNotice(legacy.slice(header.length)), body);
    assert.equal(updateNotice(legacy, slug), first);
    assert.equal(stripMirrorNotice(first.slice(header.length).replaceAll("\n", "\r\n")), body.replaceAll("\n", "\r\n"));
    const modified = first.replace("date:", "written_at: '2025-01-02'\ndate:");
    const updated = updateNotice(modified, slug);
    assert.match(updated, /初稿執筆日：2025年1月2日/);
    assert.doesNotMatch(updated, /2026年/);
    const draft = "---\npublished: false\n---\n下書き";
    assert.equal(updateNotice(draft, slug), draft);
    assert.throws(() => updateNotice(header.replace("date:", "missing:"), slug), /written_at/);
});

test("外部記事と非公開記事は変換しない", () => {
    const resolve = articleLinks([{slug: "k8s-upgrade", published: true}, {slug: "draft", published: false}]);
    assert.equal(resolve(`${zennBase}k8s-upgrade-notes`).blog, "/articles/k8s-upgrade");
    assert.equal(resolve(`${zennBase}draft`), undefined);
    assert.equal(resolve("https://zenn.dev/other/articles/k8s-upgrade-notes"), undefined);
});

test("個人ブログでは既存のZennリンクもカードもローカル記事を参照する", async t => {
    const dir = temp(t);
    symlinkSync(join(process.cwd(), "node_modules"), join(dir, "node_modules"));
    const outfile = join(dir, "renderer.mjs");
    await build({entryPoints: ["src/lib/md.ts"], outfile, bundle: true, packages: "external", platform: "node", format: "esm"});
    const {renderArticle} = await import(pathToFileURL(outfile).href);
    const api = join(dir, "api.mjs");
    await build({entryPoints: ["src/lib/api.ts"], outfile: api, bundle: true, packages: "external", platform: "node", format: "esm"});
    const {getArticle, getAllArticles} = await import(pathToFileURL(api).href);
    const articles = await getAllArticles();
    for (const slug of ["k8s-upgrade", "gitea-upgrade-1.17-to-1.26"]) {
        assert.ok(articles.some(article => article.slug === slug));
        const article = await getArticle(slug);
        assert.ok(article.content.length > 0);
        assert.doesNotMatch(article.content, /初稿執筆日/);
        assert.doesNotMatch(article.content, /Zennでは表示が崩れる/);
    }
    const url = `${zennBase}ktor_application_01`;
    const html = await renderArticle({content: `[前回](${url}#part)\n\n${url}\n\n/articles/ktor_application_01\n\n\`${url}\``});
    assert.ok(html.includes('href="/articles/ktor_application_01#part"'));
    assert.equal(html.split('href="/articles/ktor_application_01"').length, 3);
    assert.ok(html.includes("Kotlinでつくるサーバサイドアプリケーション"));
    assert.ok(html.includes(`<code>${url}</code>`));
    assert.doesNotMatch(html, /初稿執筆日/);
});
