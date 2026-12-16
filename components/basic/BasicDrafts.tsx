"use client";

import { createContext, useContext, useEffect, type Dispatch, type SetStateAction } from "react";

// Shared dialogs also appear in Basic, which owns its navigation guard and
// does not render AppShell. Count active editors, never their private values.
export const BasicDrafts = createContext<Dispatch<SetStateAction<number>> | null>(null);

export function useBasicDraft(dirty: boolean) {
    const count = useContext(BasicDrafts);
    useEffect(() => {
        if (!dirty || !count) return;
        count(n => n + 1);
        return () => count(n => n - 1);
    }, [count, dirty]);
}
