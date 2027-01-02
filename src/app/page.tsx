import type {Metadata} from "next";
import Link from "next/link";
import {FiArrowRight, FiBookOpen, FiBriefcase, FiFolder, FiMapPin, FiMonitor, FiServer, FiSmartphone} from "react-icons/fi";
import {workItems} from "@/lib/works";
import {CommandPrompt} from "@/app/_common/commandPrompt";
import {Panel, Tag} from "@/app/_common/panel";
import {WorkCard} from "@/app/_common/workCard";
import styles from "./home.module.css";

const description = "Kotlin・Android・バックエンド開発を中心に、技術記事と個人開発プロダクトを公開するmilkcocoaのポートフォリオ。";

export const metadata: Metadata = {
    title: {
        absolute: "ここあさんの倉庫",
    },
    description,
    alternates: {
        canonical: "/",
    },
    openGraph: {
        title: "ここあさんの倉庫",
        description,
        url: "/",
        type: "website",
        locale: "ja_JP",
    },
    twitter: {
        card: "summary_large_image",
        title: "ここあさんの倉庫",
        description,
        creator: "@milkcocoa0902",
    },
};

const techStacks = [
    {
        title: "Server Side",
        icon: FiServer,
        color: "text-teal-300",
        groups: {
            Language: ["Kotlin", "Python", "TypeScript"],
            Framework: ["Ktor", "Django", "FastAPI", "Hono"],
            "Libraries / Tools": ["Exposed", "Koin", "Flyway", "Pydantic", "kotlinx.serialization", "kotlin.test", "Terraform"],
            "Infrastructure / Services": ["ECS", "Fargate", "ALB", "RDS", "Lambda"],
        },
    },
    {
        title: "Mobile",
        icon: FiSmartphone,
        color: "text-cyan-300",
        groups: {
            Language: ["Kotlin"],
            Framework: ["Android SDK", "Jetpack", "Android View"],
            "Libraries / Tools": ["Hilt", "Room", "DataStore", "Ktor", "Coroutines"],
            "Infrastructure / Services": ["Firebase"],
        },
    },
    {
        title: "Frontend",
        icon: FiMonitor,
        color: "text-[#d8bd99]",
        groups: {
            Language: ["JavaScript", "TypeScript"],
            Framework: ["React", "Next.js"],
            "Libraries / Tools": ["Zod", "Axios"],
            "Infrastructure / Services": ["S3", "CloudFront", "Cloudflare", "Node.js"],
        },
    },
];

export default function Home() {
    return (
        <div className="mt-6 mb-16 space-y-11 sm:mt-9 sm:space-y-14">
            <header className={`${styles.profile} rounded-2xl border border-slate-800 bg-slate-900 px-5 pt-5 pb-8 sm:px-9 sm:pt-6 sm:pb-9 lg:px-12 lg:pt-8 lg:pb-12`}>
                <CommandPrompt command="whoami" />
                <h1 className="text-4xl font-semibold tracking-tight text-slate-50 sm:text-5xl">milkcocoa</h1>
                <p className="mt-3 font-mono text-sm text-teal-300 sm:text-base">Kotlin Backend Engineer</p>
                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-300">
                    <span className="inline-flex items-center gap-2">
                        <FiBriefcase aria-hidden="true" /> Cocoa Tech. Lab.
                    </span>
                    <span className="inline-flex items-center gap-2">
                        <FiMapPin aria-hidden="true" /> Osaka, Japan
                    </span>
                </div>
                <div className="mt-6 max-w-lg space-y-2 sm:w-3/5 lg:w-1/2">
                    <p className="text-sm leading-7 text-slate-100 sm:text-base sm:leading-7">
                        Kotlin・Android・バックエンド開発を中心に、<br className="hidden lg:block" />技術記事と個人開発プロダクトを公開しています。
                    </p>
                    <p lang="en" className="text-sm leading-relaxed text-slate-300">
                        Crafting backend systems, Android apps, and indie tools with Kotlin — sharing technical notes along the way.
                    </p>
                </div>
                <div className="mt-7 flex flex-wrap gap-3 text-sm font-semibold">
                    <Link href="/articles/p/1" className="inline-flex items-center gap-2.5 rounded-lg bg-teal-300 px-4 py-3 text-slate-950 transition-colors hover:bg-teal-200 sm:px-5">
                        <FiBookOpen size={17} aria-hidden="true" /> Articles
                    </Link>
                    <Link href="/works" className="inline-flex items-center gap-2.5 rounded-lg border border-slate-600 bg-slate-900/70 px-4 py-3 transition-colors hover:border-slate-400 hover:bg-slate-800 sm:px-5">
                        <FiFolder size={17} aria-hidden="true" /> Works
                    </Link>
                </div>
            </header>

            <section aria-labelledby="tech-stack-heading">
                <h2 id="tech-stack-heading" className="mb-5 text-2xl font-semibold tracking-tight sm:mb-6 sm:text-3xl">
                    Tech Stack
                </h2>
                <div className="grid gap-5 lg:grid-cols-3">
                    {techStacks.map(stack => (
                        <Panel key={stack.title}>
                            <h3 className="flex items-center gap-3 border-b border-slate-700/70 pb-4 text-xl font-semibold">
                                <stack.icon aria-hidden="true" size={22} className={stack.color} />
                                {stack.title}
                            </h3>
                            <dl className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
                                {Object.entries(stack.groups).map(([label, items]) => (
                                    <div key={label}>
                                        <dt className="mb-2 text-[13px] font-medium text-slate-400">{label}</dt>
                                        <dd className="flex flex-wrap gap-1.5">
                                            {items.map(name => <Tag key={name}>{name}</Tag>)}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </Panel>
                    ))}
                </div>
            </section>

            <section aria-labelledby="works-heading">
                <div className="mb-5 flex items-center justify-between sm:mb-6">
                    <h2 id="works-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">Works</h2>
                    <Link href="/works" className="inline-flex items-center gap-2 py-2 text-sm font-medium text-teal-300 hover:text-teal-200">
                        View all <FiArrowRight aria-hidden="true" />
                    </Link>
                </div>
                <div className="grid gap-5 lg:grid-cols-2">
                    {workItems(4, 0).map(item => <WorkCard key={item.title} item={item} heading="h3" />)}
                </div>
            </section>
        </div>
    );
}
