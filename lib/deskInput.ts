import { createHash } from "node:crypto";
import { z } from "zod";

export class DeskInputError extends Error {}

export function requestFingerprint(fields: readonly unknown[]) {
    return createHash("sha256").update(JSON.stringify(fields)).digest("hex");
}

export const deskRequestId = z.uuid();
export const deskVersion = z.coerce.number().int().min(1).max(2147483646);
export function deskPage(value: string | undefined) {
    return Math.min(100000, Math.max(1, Number.parseInt(value ?? "1", 10) || 1));
}
