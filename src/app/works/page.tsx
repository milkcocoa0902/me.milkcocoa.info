import type {Metadata} from "next";
import {workCount, workItems} from "@/lib/works";
import {WorkCard} from "@/app/_common/workCard";
import {CommandPrompt} from "@/app/_common/commandPrompt";

export const metadata: Metadata = {
    title: "Works",
    description: "milkcocoaが開発したKotlinライブラリ、Androidアプリ、デスクトップツールなどの制作物一覧。",
    alternates: {
        canonical: "/works",
    },
    openGraph: {
        title: "Works - ここあさんの倉庫",
        description: "milkcocoaが開発したKotlinライブラリ、Androidアプリ、デスクトップツールなどの制作物一覧。",
        url: "/works",
        type: "website",
        locale: "ja_JP",
    },
    twitter: {
        card: "summary_large_image",
        title: "Works - ここあさんの倉庫",
        description: "milkcocoaが開発したKotlinライブラリ、Androidアプリ、デスクトップツールなどの制作物一覧。",
        creator: "@milkcocoa0902",
    },
};

export default function WorksPage() {
    const works = workItems(workCount(), 0);

    return (
        <article className="my-6 space-y-6 text-slate-100 sm:my-8">
            <header>
                <CommandPrompt command="ls ~/works" />
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Works</h1>
                <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-200 sm:text-base">
                    Kotlinライブラリ、Androidアプリ、デスクトップツールを中心とした制作物を紹介します。
                </p>
            </header>

            <div className="grid gap-5 lg:grid-cols-2">
                {works.map(item => <WorkCard key={item.title} item={item} heading="h2" />)}
            </div>
        </article>
    );
}
