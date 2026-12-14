import type { Prisma } from "@/app/generated/prisma/client";

export function cashSources(branchId: string, range: { gte?: Date; lt?: Date; lte?: Date }) {
    return {
        receipts: { branchId, voidedAt: null, collectedAt: range },
        legacy: { branchId, ledgerBacked: false, status: "PAID",
            paidAt: range, resolutionEvents: { none: { source: "IMPORT_EXECUTION" } } },
    } as const;
}

/** Dated receipts and eligible historical cash. Imported resolutions cannot establish a collection date. */
export async function recordedCollections(
    client: Pick<Prisma.TransactionClient, "payment" | "feeCollection">,
    branchId: string,
    range: { gte?: Date; lt?: Date; lte?: Date },
) {
    const source = cashSources(branchId, range);
    const [actual, legacy] = await Promise.all([
        client.feeCollection.aggregate({ where: source.receipts, _sum: { amount: true } }),
        client.payment.aggregate({ where: source.legacy, _sum: { amount: true } }),
    ]);
    return (actual._sum.amount ?? 0) + (legacy._sum.amount ?? 0);
}
