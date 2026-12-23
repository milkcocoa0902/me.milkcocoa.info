import {readFileSync, readdirSync, writeFileSync} from "node:fs";
import matter from "gray-matter";
import {blogSlug} from "../src/lib/articleLinks.mjs";
import {mirrorNotice, stripMirrorNotice} from "../src/lib/mirrorNotice.mjs";

export function updateNotice(source, slug) {
    const {data, content} = matter(source);
    if (data.published !== true) return source;
    const newline = source.includes("\r\n") ? "\r\n" : "\n";
    const notice = mirrorNotice(blogSlug(slug), data).replaceAll("\n", newline);
    const body = stripMirrorNotice(content);
    const header = source.slice(0, source.length - content.length);
    return header + notice + newline + (body.startsWith(newline) ? body : newline + body);
}

if (import.meta.main) {
    for (const name of readdirSync("articles").filter(name => name.endsWith(".md"))) {
        const path = `articles/${name}`;
        const source = readFileSync(path, "utf8");
        const updated = updateNotice(source, name.slice(0, -3));
        if (source !== updated) {
            writeFileSync(path, updated);
            console.log(path);
        }
    }
}
