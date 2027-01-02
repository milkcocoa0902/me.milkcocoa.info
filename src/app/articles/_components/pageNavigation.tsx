import Link from "next/link";
import {FiChevronLeft, FiChevronRight} from "react-icons/fi";

export default function PageNavigation({current, isLastPage}: {current: number; isLastPage: boolean}) {
    const linkClass = "inline-flex items-center gap-1 rounded-lg px-2 py-3 text-sm text-teal-300 transition-colors hover:bg-slate-900 aria-disabled:pointer-events-none aria-disabled:text-slate-500";
    const previous = <><FiChevronLeft aria-hidden="true" />前のページ</>;
    const next = <>次のページ<FiChevronRight aria-hidden="true" /></>;

    return (
        <nav aria-label="記事一覧のページ送り" className="flex items-center justify-center gap-3 sm:gap-6">
            {current === 1 ? (
                <span aria-disabled="true" className={linkClass}>{previous}</span>
            ) : (
                <Link href={`/articles/p/${current - 1}`} rel="prev" className={linkClass}>{previous}</Link>
            )}
            <span aria-current="page" className="font-mono text-sm">{current}</span>
            {isLastPage ? (
                <span aria-disabled="true" className={linkClass}>{next}</span>
            ) : (
                <Link href={`/articles/p/${current + 1}`} rel="next" className={linkClass}>{next}</Link>
            )}
        </nav>
    );
}
