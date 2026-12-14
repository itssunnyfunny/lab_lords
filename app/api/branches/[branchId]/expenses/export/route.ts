import {getSessionUser} from "@/lib/auth";
import {csvCell} from "@/lib/branchReports";
import {BranchExpenseService} from "@/services/branchExpense.service";
import {DeskInputError} from "@/lib/deskInput";
import {BranchAccessNotFoundError} from "@/services/accessPolicy.service";
import {translateOwnedText} from "@/lib/i18n";

export async function GET(req:Request,{params}:{params:Promise<{branchId:string}>}){
    const user=await getSessionUser(); if(!user)return new Response(null,{status:401});
    const {branchId}=await params;
    const month=new URL(req.url).searchParams.get("month")??"";
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return new Response("Choose a valid month.",{status:400});
    try{
        const data=await BranchExpenseService.report(user.id,branchId,month,1,true);
        const t=(value:string)=>translateOwnedText(data.documentLanguage,value);
        const records:(string|number)[][]=[["Paid on","Category","Amount INR","Note","Recorded by","Status","Reversal reason","Reversed by","Reversed at"].map(t),
            ...data.rows.map(r=>[r.paidOn.toISOString().slice(0,10),t(r.category),r.amount,r.note,r.actor.name??"",t(r.reversedAt?"Reversed":"Paid"),r.reason??"",r.reversal?.name??"",r.reversedAt?.toISOString()??""]),
            [],[t("Student fees collected"),data.collected],[t("Paid expenses"),data.paid],[t("Cash surplus from recorded activity"),data.surplus]];
        return new Response("\uFEFF"+records.map(r=>r.map(csvCell).join(",")).join("\r\n")+"\r\n",{headers:{
            "Cache-Control":"private, no-store","Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="branch-expenses-'+month+'.csv"'}});
    }catch(e){if(e instanceof DeskInputError)return new Response(e.message,{status:400});
        if(e instanceof BranchAccessNotFoundError)return new Response(null,{status:404});
        if(e instanceof Error && e.message.startsWith("Unauthorized"))return new Response(null,{status:403}); throw e;}
}
