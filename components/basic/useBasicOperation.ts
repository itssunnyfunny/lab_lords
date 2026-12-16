"use client";
import { useEffect, useRef, useState } from "react";
import { hasBranchCapability } from "@/lib/branchCapabilities";
import type { BranchAccess } from "@/types";
export type BasicOperation = { version: 1; scope: string; kind: "student" | "edit" | "status" | "assign" | "move" | "payment" | "setup"; url: string; method: "POST" | "PATCH"; body: Record<string, unknown>; key: string };
export class OperationError extends Error { constructor(message: string, readonly status: number) { super(message); } }
export async function basicRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch("/api" + url, { cache: "no-store", ...options });
    const value = await response.json().catch(() => undefined);
    if (!response.ok) throw new OperationError(value?.error ?? "Unable to confirm the operation.", response.status);
    // Only a receipt lookup may legitimately return null. A truncated success
    // response must never authorize another payment or clear the frozen request.
    if (value === undefined || (value === null && options.method)) throw new Error("Unable to confirm the operation.");
    return value as T;
}
/** No dispatch in effects: reload, identity changes and navigation cannot replay a command. */
export function useBasicOperation(ownerKey: string, access: BranchAccess, onConfirmed: () => void) {
    const scope = encodeURIComponent(ownerKey) + ":" + access.branchId;
    const storageKey = "basic-operation:v1:" + scope;
    const [commands, setCommands] = useState<BasicOperation[]>([]);
    // Losing one capability must not block unrelated work or erase its recovery key.
    // The normal single-command storage format stays unchanged.
    const saved = commands.find(command => {
        if (command.scope !== scope) return false;
        if (command.kind === "move") return hasBranchCapability(access, "allocationsManage");
        if (command.kind === "payment") return hasBranchCapability(access, "paymentsRecord");
        return true;
    });
    const readablePayment = !saved && hasBranchCapability(access, "paymentsView")
        ? commands.find(command => command.scope === scope && command.kind === "payment") : undefined;
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");
    const live = useRef(true), busy = useRef(false);
    useEffect(() => {
        live.current = true;
        try {
            const value = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") as (BasicOperation & { deferred?: BasicOperation[] }) | null;
            if (value?.version === 1 && value.scope === scope) {
                const { deferred = [], ...first } = value;
                setCommands([first, ...deferred.filter(item => item.version === 1 && item.scope === scope)]);
            } else setCommands([]);
        } catch { setError("Saved recovery details are unavailable. Check the records before trying again."); }
        return () => { live.current = false; };
    }, [scope, storageKey]);
    function persist(next: BasicOperation[]) {
        const [first, ...deferred] = next;
        if (!first) sessionStorage.removeItem(storageKey);
        else sessionStorage.setItem(storageKey, JSON.stringify(deferred.length ? { ...first, deferred } : first));
        if (live.current) { setCommands(next); setError(""); }
    }
    function clear(command = saved) {
        if (command) persist(commands.filter(item => item.key !== command.key));
    }
    async function run<T>(command: BasicOperation, onValidationError?: () => void): Promise<T | undefined> {
        if (busy.current || (saved && command.key !== saved.key)) return;
        busy.current = true;
        try {
            // Storage failure must stop the dispatch, rather than lose its recovery identity.
            persist([command, ...commands.filter(item => item.key !== command.key)]);
            if (live.current) setPending(true);
            const result = await basicRequest<T>(command.url, {
                method: command.method, headers: {
                    "Content-Type": "application/json", "Idempotency-Key": command.key,
                    ...(command.kind === "payment" ? { "X-Collection-Account": ownerKey } : {}),
                },
                body: JSON.stringify(command.body),
            });
            clear(command);
            if (live.current) onConfirmed();
            return live.current ? result : undefined;
        } catch (cause) {
            // Only explicit validation rejections are conclusive. Access/transport errors
            // can follow a committed response; retain the frozen request for recovery.
            if (cause instanceof OperationError && (cause.status === 400 ||
                (command.kind === "move" && cause.status === 409 && cause.message === "Seat is under repair."))) {
                clear(command);
                if (live.current) onValidationError?.();
            }
            if (live.current) setError(cause instanceof Error ? cause.message : "Unable to confirm the operation.");
        } finally { busy.current = false; if (live.current) setPending(false); }
    }
    const command = (kind: BasicOperation["kind"], url: string, method: BasicOperation["method"], body: Record<string, unknown>): BasicOperation => ({
        version: 1, scope, kind, url, method, body, key: crypto.randomUUID(),
    });
    return { saved, readablePayment, pending, error, setError, run, clear, command };
}
