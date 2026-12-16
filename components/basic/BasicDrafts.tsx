"use client";

import { createContext, useContext, useEffect, type Dispatch, type SetStateAction } from "react";

// Shared dialogs also appear in Basic, which owns its navigation guard and
// does not render AppShell. Count active editors, never their private values.
type EditorCounts = { dirty: number; pending: number };
export const BasicDrafts = createContext<Dispatch<SetStateAction<EditorCounts>> | null>(null);

export function useBasicDraft(dirty: boolean, pending = false) {
    const count = useContext(BasicDrafts);
    useEffect(() => {
        if ((!dirty && !pending) || !count) return;
        const register = (delta: number) => count(current => ({
            dirty: current.dirty + (dirty ? delta : 0),
            pending: current.pending + (pending ? delta : 0),
        }));
        register(1);
        return () => register(-1);
    }, [count, dirty, pending]);
}
