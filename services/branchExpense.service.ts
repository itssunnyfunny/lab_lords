import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AccessPolicy } from "@/services/accessPolicy.service";
import { dashboardDateOffset, dashboardMonth, dashboardToday } from "@/lib/dashboardMath";
import { DeskInputError, deskRequestId, requestFingerprint } from "@/lib/deskInput";
import { runSerializableTransaction } from "@/lib/serializableTransaction";
import { FORM_LIMITS } from "@/lib/formValidation";
import { cashSources, recordedCollections } from "@/analytics/recordedCollections";
import { normalizeLanguage } from "@/lib/i18n/language";

export const expenseCategories = ["Rent","Electricity","Cleaning","Supplies","Repairs","Other"] as const;
const paidExpense = z.object({paidOn:z.iso.date(),
    amount:z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(FORM_LIMITS.moneyMax)),note:z.string().trim().max(240)});
const expense = z.union([
    paidExpense.extend({ sourceId: deskRequestId }),
    paidExpense.extend({ id: deskRequestId, category: z.enum(expenseCategories) }),
]);
const reversal = z.object({id:deskRequestId,reason:z.string().trim().min(1).max(240)});
const monthFormat = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const dateOnly = (day:string)=>new Date(day+"T00:00:00Z");
const previousMonth = (month: string) => dashboardDateOffset(month + "-01", -1).slice(0, 7);
const priorDates = (month: string) => ({ gte: dateOnly(previousMonth(month) + "-01"), lt: dateOnly(month + "-01") });
// A paid entry can supply one bill in its immediately following month. Manual requests are UUIDs.
const monthlyKey = (sourceId: string) => "monthly:" + sourceId;
const billPageSize = 5;

export class BranchExpenseService {
    static async record(actor:string,branchId:string,raw:unknown) {
        const data=expense.parse(raw);
        return runSerializableTransaction(async tx=>{
            const access=await AccessPolicy.authorizeAction(actor,branchId,"view_payments",tx);
            await AccessPolicy.authorizeAction(actor,branchId,"manage_branch",tx,true);
            if(data.paidOn>dashboardToday(new Date(),access.timezone)) throw new DeskInputError("Choose a payment date today or earlier.");
            const {amount, note, paidOn}=data;
            const original = "sourceId" in data ? await tx.branchExpense.findFirst({
                where: { branchId, id: data.sourceId, reversedAt: null, paidOn: priorDates(paidOn.slice(0, 7)) },
                select: { category: true },
            }) : null;
            const category = "category" in data ? data.category : original?.category;
            if (!category) throw new DeskInputError("Expense unavailable.");
            const requestId = "sourceId" in data ? monthlyKey(data.sourceId) : data.id;
            const fingerprint=requestFingerprint([category,amount,paidOn,note]);
            if ("sourceId" in data) {
                // The unique request key includes actorId. Check across staff inside the
                // serializable transaction as two managers can review the same bill.
                const recorded = await tx.branchExpense.findFirst({
                    where: { branchId, requestId },
                    select: { actorId: true, fingerprint: true, reversedAt: true },
                });
                if (recorded) {
                    if (!recorded.reversedAt && recorded.actorId === actor && recorded.fingerprint === fingerprint) return;
                    throw new DeskInputError("This bill was already recorded. Check the expense register.");
                }
            }
            const identity={branchId,actorId:actor,requestId};
            const row=await tx.branchExpense.upsert({where:{branchId_actorId_requestId:identity},update:{},
                create:{...identity,category,amount,note,paidOn:dateOnly(paidOn),fingerprint},select:{fingerprint:true}});
            if(row.fingerprint!==fingerprint)throw new DeskInputError("That entry changed. Refresh the register.");
        });
    }

    static async reverse(actor:string,branchId:string,raw:unknown) {
        const data=reversal.parse(raw);
        return runSerializableTransaction(async tx=>{
            const access=await AccessPolicy.authorizeAction(actor,branchId,"view_payments",tx,true);
            if(!access.isOwner)throw new DeskInputError("Only the owner can reverse an expense.");
            const row=await tx.branchExpense.findFirst({where:{id:data.id,branchId}});
            if(!row)throw new DeskInputError("Expense unavailable.");
            if(row.reversedAt){if(row.reversedBy===actor&&row.reason===data.reason)return;throw new DeskInputError("This expense was already reversed.");}
            await tx.branchExpense.update({where:{id:row.id,branchId},data:{reversedBy:actor,reversedAt:new Date(),reason:data.reason}});
        });
    }

    static async report(actor:string,branchId:string,requestedMonth:string|undefined,page:number,exportAll=false,
        detail?: "receipts" | "legacy", detailPage=1, billPage=1) {
        return prisma.$transaction(async tx=>{
            const access=await AccessPolicy.authorizeAction(actor,branchId,"view_payments",tx);
            const today=dashboardToday(new Date(),access.timezone);
            const month=monthFormat.parse(requestedMonth||today.slice(0,7));
            const bounds=dashboardMonth(month,access.timezone);
            const within={gte:bounds.start,lt:bounds.end};
            const where={branchId,paidOn:{gte:dateOnly(bounds.first),lt:dateOnly(bounds.next)}};
            const source=cashSources(branchId,within);
            const detailWindow={skip:(detailPage-1)*40,take:41};
            const [collected,preferences,expenses,rows,receipts,legacy,prior]=await Promise.all([
                recordedCollections(tx,branchId,within),
                tx.user.findUniqueOrThrow({where:{id:actor},select:{interfaceLanguage:true,documentLanguage:true}}),
                tx.branchExpense.aggregate({where:{...where,reversedAt:null},_sum:{amount:true}}),
                tx.branchExpense.findMany({where,orderBy:[{paidOn:"desc"},{id:"desc"}],skip:exportAll?0:(page-1)*40,take:exportAll?10001:41,
                    include:{actor:{select:{name:true}},reversal:{select:{name:true}}}}),
                detail==="receipts" ? tx.feeCollection.findMany({where:source.receipts,orderBy:[{collectedAt:"desc"},{id:"desc"}],
                    ...detailWindow,select:{receiptNumber:true,amount:true,collectedAt:true}}) : [],
                detail==="legacy" ? tx.payment.findMany({where:source.legacy,orderBy:[{paidAt:"desc"},{id:"desc"}],
                    ...detailWindow,select:{id:true,amount:true,paidAt:true}}) : [],
                !exportAll && access.permissions.manage_branch && month <= today.slice(0, 7)
                    ? tx.branchExpense.findMany({
                        where: { branchId, paidOn: priorDates(month), reversedAt: null },
                        orderBy: [{ paidOn: "asc" }, { id: "asc" }],
                        skip: (billPage - 1) * billPageSize, take: billPageSize + 1,
                        select: { id: true, category: true, amount: true, paidOn: true, note: true },
                    }) : [],
            ]);
            if(exportAll&&rows.length>10000)throw new DeskInputError("This export exceeds 10,000 expenses.");
            const bills = prior.slice(0, billPageSize);
            const matches = bills.length ? await tx.branchExpense.findMany({
                where: { ...where, OR: [
                    { requestId: { in: bills.map(b => monthlyKey(b.id)) } },
                    ...bills.map(({ category, note }) => ({ category, note, reversedAt: null })),
                ] },
                select: { requestId: true, reversedAt: true, category: true, note: true, amount: true, paidOn: true },
            }) : [];
            const paid=expenses._sum.amount??0;
            return {month,today,collected,paid,surplus:collected-paid,
                previousMonth: previousMonth(month), nextMonth: bounds.next.slice(0, 7),
                moreBills: prior.length > billPageSize,
                bills: bills.map(bill => ({
                    ...bill, recorded: matches.find(row => row.requestId === monthlyKey(bill.id)),
                    similar: matches.some(row => !row.reversedAt && row.note === bill.note && row.category === bill.category),
                })),
                interfaceLanguage:normalizeLanguage(preferences.interfaceLanguage), documentLanguage:normalizeLanguage(preferences.documentLanguage),
                cashRows:[...receipts.map(r=>({reference:r.receiptNumber,amount:r.amount,at:r.collectedAt})),
                    ...legacy.map(r=>({reference:r.id,amount:r.amount,at:r.paidAt!}))].slice(0,40),
                moreCash:receipts.length>40||legacy.length>40, timezone:access.timezone,
                rows:exportAll?rows:rows.slice(0,40),more:!exportAll&&rows.length>40};
        },{isolationLevel:"RepeatableRead"});
    }
}
