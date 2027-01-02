import React from "react";

export function MainContent({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <div className="mx-auto w-full max-w-[1248px] px-4 sm:px-6 lg:px-8">
            {children}
        </div>
    )
}
