import Image from "next/image";
import Link from "next/link";
import {FiArrowRight, FiArrowUpRight} from "react-icons/fi";
import type {Work} from "@/lib/works";
import {Panel, Tag} from "./panel";

export function WorkCard({item, heading: Heading}: {item: Work; heading: "h2" | "h3"}) {
    const internal = item.href?.startsWith("/");
    const Arrow = internal ? FiArrowRight : FiArrowUpRight;
    const content = (
        <Panel interactive={!!item.href} className="h-full" bodyClassName="flex h-full flex-col p-5 sm:p-6">
            <div className="overflow-hidden rounded-lg bg-slate-950">
                <Image
                    src={item.image}
                    alt={item.title}
                    sizes="(min-width: 1248px) 532px, (min-width: 1024px) 43vw, calc(100vw - 5rem)"
                    className="h-48 w-full object-cover"
                />
            </div>
            <div className="mt-5 flex items-center justify-between gap-2">
                <Heading className="text-xl font-semibold text-slate-50 transition-colors group-hover:text-teal-200">
                    {item.title}
                </Heading>
                {item.href && <Arrow size={20} aria-hidden="true" className="text-slate-400 group-hover:text-teal-300" />}
            </div>
            <p className="mt-2 mb-4 text-sm leading-7 text-slate-300">{item.description}</p>
            <div className="mt-auto flex flex-wrap gap-1.5">
                {item.stack.map(tech => <Tag key={tech}>{tech}</Tag>)}
            </div>
        </Panel>
    );

    if (!item.href) return <section aria-label={item.title}>{content}</section>;
    if (internal) return <Link href={item.href} className="rounded-2xl">{content}</Link>;
    return (
        <a href={item.href} target="_blank" rel="noopener noreferrer" className="rounded-2xl">
            {content}
        </a>
    );
}
