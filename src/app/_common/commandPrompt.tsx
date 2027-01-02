export function CommandPrompt({command}: {command: string}) {
    return (
        <p aria-hidden="true" className="mb-2 flex flex-wrap gap-x-[1ch] font-mono text-xs leading-5 text-slate-400 sm:text-[13px]">
            <span>milkcocoa@warehouse:~</span>
            <span className="flex min-w-0 gap-[1ch] text-slate-200">
                <span className="text-teal-300">$</span>
                <span className="wrap-anywhere">{command}</span>
            </span>
        </p>
    );
}
