"use client";

import {FiCoffee} from "react-icons/fi";
import Link from "next/link";
import {usePathname} from "next/navigation";

type Menu = {
    text: string
    to: string
    matches: (pathname: string) => boolean
}

const menuItems: Menu[] = [
    {
        text: "About",
        to: "/",
        matches: (pathname) => pathname === "/",
    },
    {
        text: "Articles",
        to: "/articles/p/1",
        matches: (pathname) => pathname.startsWith("/articles"),
    },
    {
        text: "Works",
        to: "/works",
        matches: (pathname) => pathname.startsWith("/works"),
    },
    {
        text: "GPG Key",
        to: "/gpg",
        matches: (pathname) => pathname.startsWith("/gpg"),
    },
    {
        text: "Contact",
        to: "/contact",
        matches: (pathname) => pathname.startsWith("/contact"),
    },
]

export function Header() {
    const pathname = usePathname();

    return (
        <header className="sticky top-0 z-[1000] border-b border-slate-800 bg-slate-950/95 backdrop-blur">
            <div className="mx-auto flex max-w-[1248px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
                <Link href="/" className="hidden items-center gap-2.5 font-mono text-sm text-slate-200 transition-colors hover:text-teal-200 md:flex">
                    <FiCoffee className="text-teal-300" size={21} aria-hidden="true" />
                    me.milkcocoa.info
                </Link>
                <nav aria-label="メインナビゲーション" className="w-full md:w-auto">
                    <ul className="flex flex-wrap items-center justify-between gap-x-2 sm:gap-x-8">
                        {menuItems.map((menu) => (
                            <li key={menu.to}>
                                <Link
                                    href={menu.to}
                                    aria-current={menu.matches(pathname) ? "page" : undefined}
                                    className="flex min-h-14 items-center whitespace-nowrap border-b-2 border-transparent pt-0.5 text-[13px] font-medium text-slate-300 transition-colors hover:text-slate-50 aria-[current=page]:border-teal-400 aria-[current=page]:text-teal-200 sm:text-[15px] md:min-h-17"
                                >
                                    {menu.text}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </nav>
            </div>
        </header>
    );
}
