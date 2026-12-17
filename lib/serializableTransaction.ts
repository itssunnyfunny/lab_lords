import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/app/generated/prisma/client";

function isRetryableSqlState(code: unknown) {
    return code === "40001" || code === "40P01";
}

function isTransactionWriteConflict(error: unknown) {
    if (!error || typeof error !== "object") return false;

    // A conflict during COMMIT can escape directly from Prisma's PostgreSQL
    // adapter, without a Prisma error code. Only retry a known rollback.
    if ("name" in error && error.name === "DriverAdapterError" && "cause" in error) {
        const cause = error.cause;
        return cause !== null && typeof cause === "object" && "originalCode" in cause
            && isRetryableSqlState(cause.originalCode);
    }

    if (!("code" in error)) return false;
    if (error.code === "P2034") return true;
    if (error.code !== "P2010" || !("meta" in error)) return false;

    // Prisma's PostgreSQL adapter surfaces raw FOR UPDATE conflicts as P2010.
    const meta = error.meta as { code?: string; driverAdapterError?: { cause?: { originalCode?: string } } } | undefined;
    return isRetryableSqlState(meta?.driverAdapterError?.cause?.originalCode ?? meta?.code);
}

/** Retry the complete validated operation after PostgreSQL serialization conflicts. */
export async function runSerializableTransaction<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    for (let attempt = 1; attempt <= 3; attempt++) {
        try { return await prisma.$transaction(operation, { isolationLevel: "Serializable" }); }
        catch (error) {
            if (attempt === 3 || !isTransactionWriteConflict(error)) throw error;
        }
    }
    throw new Error("The operation could not be completed.");
}
