export const blogBase = "https://me.milkcocoa.info/articles/";
export const zennBase = "https://zenn.dev/milkcocoa0902/articles/";

// Keep existing blog URLs when the filename does not meet Zenn's slug rules.
const aliases = new Map([
    ["k8s-upgrade", "k8s-upgrade-notes"],
    ["gitea-upgrade-1.17-to-1.26", "gitea-upgrade-1-17-to-1-26"],
]);

export function zennSlug(slug) {
    return aliases.get(slug) ?? slug;
}

const blogSlugs = new Map([...aliases].map(([blog, zenn]) => [zenn, blog]));

export function blogSlug(slug) {
    return blogSlugs.get(slug) ?? slug;
}

export function articleLinks(articles) {
    const links = new Map();
    for (const article of articles) {
        if (!article.published) continue;
        const slug = zennSlug(article.slug);
        if (links.has(zennBase + slug)) throw new Error(`Duplicate Zenn slug: ${slug}`);
        for (const base of [blogBase, "/articles/", zennBase]) {
            links.set(base + article.slug, article);
        }
        links.set(zennBase + slug, article);
    }
    return (url) => {
        const [, path, suffix] = url.match(/^([^?#]*)(.*)$/);
        const article = links.get(path.replace(/\/$/, ""));
        if (!article) return;
        return {
            article,
            blog: `/articles/${article.slug}${suffix}`,
        };
    };
}
