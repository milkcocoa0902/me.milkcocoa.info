import type {Metadata} from "next";
import {Panel} from "@/app/_common/panel";
import {CommandPrompt} from "@/app/_common/commandPrompt";
import {ContactForm} from "./_components/ContactForm";

export const metadata: Metadata = {
    title: "お問い合わせ",
    description: "個人事業に関するソフトウェア開発・技術相談・執筆・登壇・協業のご相談窓口です。",
    alternates: {canonical: "/contact"},
};

export default function ContactPage() {
    return <div className="mx-auto my-6 max-w-3xl space-y-6 text-slate-100 sm:my-8">
        <header>
            <CommandPrompt command="contact --business" />
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">お問い合わせ</h1>
        </header>
        <p className="leading-8 text-slate-300">個人事業として、ソフトウェア開発や技術相談、執筆・登壇・協業などのご相談を受け付けています。</p>
        <Panel>
            <ContactForm siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()} />
        </Panel>
    </div>;
}
