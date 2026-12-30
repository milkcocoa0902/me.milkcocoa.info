"use client";

import {useState} from "react";
import styles from "./copy-button.module.css";

type CopyButtonProps = {
    text: string;
    label?: string;
};

export function CopyButton({text, label = "コードをコピー"}: CopyButtonProps) {
    const [status, setStatus] = useState("");

    function announce(message: string) {
        setStatus((previous) => previous === message ? `${message}\u00a0` : message);
    }

    async function copyText() {
        announce("コピーしています…");
        try {
            await navigator.clipboard.writeText(text);
            announce("コピーしました。");
        } catch {
            announce("コードを選択してコピーしてください。");
        }
    }

    return (
        <div className={styles.control}>
            <button type="button" className={styles.button} onClick={copyText}>
                {label}
            </button>
            <p className={styles.status} role="status" aria-live="polite" aria-atomic="true">
                {status}
            </p>
        </div>
    );
}
