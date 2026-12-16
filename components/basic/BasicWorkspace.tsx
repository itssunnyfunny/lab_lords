"use client";
import { AdmissionDeskButton } from "@/components/admissions/AdmissionDesk";
import { BasicRoster, initialRoster } from "./BasicRoster";
import { AppSelect } from "@/components/ui/AppSelect";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { RouteTitleUpdater } from "@/components/layout/RouteTitleUpdater";
import { usePathname, useRouter } from "next/navigation";
import { PhoneCall, ListOrdered, ReceiptText, Armchair, ArrowLeft, ArrowRight, Check, ChevronRight, House, IndianRupee, Plus, Settings, UploadCloud, Users } from "lucide-react";
import { WorkspaceSwitcher } from "@/components/layout/WorkspaceSwitcher";
import { SidebarFrame } from "@/components/layout/SidebarFrame";
import { SidebarItem } from "@/components/layout/SidebarItem";
import { NavigationDrawer } from "@/components/layout/NavigationDrawer";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { Menu } from "lucide-react";
import { useUserPreferences } from "@/components/settings/UserPreferencesApplier";
import { useTranslation } from "@/components/settings/LocalizedText";
import { getBranchCapabilityDecision, hasBranchCapability, type BranchCapabilityKey } from "@/lib/branchCapabilities";
import { validatePhone, validateRequiredText } from "@/lib/formValidation";
import type { BranchAccess } from "@/types";
import type { StudentListItem } from "@/lib/api/students";
import type { FeeCollectionView } from "@/lib/feeCollections";
import { remainingFee } from "@/lib/feeBalance";
import { StudentMark } from "@/components/ui/StudentMark";
import { activeAllocations, loadBasicData, type BasicData } from "./data";
import { basicRequest, useBasicOperation } from "./useBasicOperation";
import { BasicStudentForm, type StudentInput } from "./BasicStudentForm";
import { BasicFees, FeeDetails, BasicHistory, BasicPaymentForm, BasicReceipt, useBasicFormat } from "./BasicFees";
import { BasicSeatMap, type BasicSeatChoice } from "./BasicSeats";
import { BasicSetup, matchesBasicSetupUpdate, useBasicSetupDrafts } from "./BasicSetup";
import { BasicStudentStatus } from "./BasicStudentStatus";
import { BasicDrafts, BasicRefreshError } from "./BasicDrafts";
import { BasicDialog } from "./BasicDialog";
import { StudentEnrollmentHistory } from "@/components/students/StudentEnrollmentHistory";
import { parseStudentRejoiningDate, validateStudentRejoiningDate } from "@/utils/studentRejoiningDate";
import { parseNullableTime, timesOverlap } from "@/utils/shiftTime";
import { BasicAdmissionReview } from "./BasicAdmissionReview";
import "@/styles/basic-product.css";
import "@/styles/basic-workspace.css";
import "@/styles/basic-forms.css";
import "@/styles/basic-seats.css";
import "@/styles/basic-fees.css";
import { useBasicNavigationGuard } from "./useBasicNavigationGuard";
import { accountBillingHref } from "@/lib/accountNavigation";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { BranchWhatsAppAccessNotice } from "@/components/whatsapp/BranchWhatsAppAccessNotice";

const areas: { key: string; label: string; capability: BranchCapabilityKey; icon: typeof House }[] = [
    { key: "", label: "Overview", capability: "basicOverview", icon: House },
    { key: "students", label: "Students", capability: "studentsView", icon: Users },
    { key: "seats", label: "Seats", capability: "seatsView", icon: Armchair },
    { key: "fees", label: "Fees", capability: "paymentsView", icon: IndianRupee },
];
export function BasicSidebar({ access, area }: { access: BranchAccess; area: string }) {
    const root = "/branch/" + access.branchId;
    const visibleAreas = areas.filter(item => hasBranchCapability(access, item.capability));
    const navigation = visibleAreas.map(({key,label,icon}) => <SidebarItem key={key} icon={icon} label={label}
        href={root+(key?"/"+key:"")} isActive={area===key || (area==="seat-repairs" && key==="seats")} density="compact" />);
    return <SidebarFrame homeHref={root} label="Branch navigation">
        {navigation}
        {access.permissions.students && <SidebarItem icon={PhoneCall} label="Enquiry callbacks" href={root+"/desk/enquiries"} isActive={area === "enquiries"} density="compact" />}
        {access.permissions.students && <SidebarItem icon={ListOrdered} label="Shift waiting list" href={root+"/desk/waiting-list"} isActive={area === "waiting-list"} density="compact" />}
        {access.permissions.view_payments && <SidebarItem icon={ReceiptText} label="Branch expenses" href={root+"/desk/expenses"} isActive={area === "expenses"} density="compact" />}
        <div className="ui-navigation-secondary">
            {hasBranchCapability(access, "importView") && <SidebarItem icon={UploadCloud} label="Import students" href={root+"/onboarding/import"} isActive={area === "imports"} density="compact" />}
            {access.permissions.manage_branch && <SidebarItem icon={Settings} label="Library setup" href={root+"/setup"} isActive={area === "setup"} density="compact" />}
            {access.isOwner && <SidebarItem icon={ArrowLeft} label="Back to organization" href={"/org/"+access.organizationId} isActive={false} density="compact" />}
        </div>
    </SidebarFrame>;
}

type Modal = { kind: "student"; id?: string } | { kind: "status"; id: string; status: "ACTIVE" | "INACTIVE" } | { kind: "enrollments"; id: string } | { kind: "admission-review"; matches: StudentListItem[] } | { kind: "payment"; id: string } | { kind: "receipt"; receipt: FeeCollectionView } | null;
export function BasicWorkspace({ access, blocked = false, onInteractionState, importContent }: { access: BranchAccess; blocked?: boolean; onInteractionState?: (state: { dirty: boolean; pending: boolean }) => void; importContent?: ReactNode }) {
    const t = useTranslation(), { money, date } = useBasicFormat(), { ownerKey } = useUserPreferences();
    const compactLayout = useMediaQuery("(max-width: 1023px)");
    const phoneLayout = useMediaQuery("(max-width: 680px)");
    const [rosterView, setRosterView] = useState(initialRoster);
    const shiftButton = useRef<HTMLButtonElement>(null);
    const [navigationOpen, setNavigationOpen] = useState(false);
    const pathname = usePathname(), router = useRouter(), root = "/branch/" + access.branchId;
    useEffect(() => { queueMicrotask(() => setNavigationOpen(false)); }, [pathname]);
    const scope = encodeURIComponent(ownerKey) + ":" + access.branchId;
    const rawArea = pathname.split("/")[3] ?? "";
    const area = rawArea === "onboarding" && pathname.split("/")[4] === "import" ? "imports" : rawArea === "payments" ? "fees" : ["settings","shifts"].includes(rawArea) ? "setup" : rawArea === "allocations" ? "seats" : rawArea;
    const studentId = area === "students" ? pathname.split("/")[4] : undefined;
    const [data,setData] = useState<BasicData | null>(null), [loading,setLoading] = useState(true), [error,setError] = useState("");
    const [revision,setRevision] = useState(0), [modal,setModal] = useState<Modal>(null);
    const modalAccess = modal?.kind === "payment" || modal?.kind === "receipt" ? "paymentsView" : "studentsView";
    const [shift,setShift] = useState(""), [selectedStudent,setSelectedStudent] = useState(""), [source,setSource] = useState("");
    const [seat,setSeat] = useState<BasicSeatChoice | null>(null);
    const seatScope = area === "seats" ? scope : null;
    const [previousSeatScope, setPreviousSeatScope] = useState(seatScope);
    // Overview shares the shift, never the student or allocation being moved.
    // Reset on departure so an explicit seat or student picked on entry survives.
    if (previousSeatScope !== seatScope) {
        setPreviousSeatScope(seatScope);
        if (previousSeatScope !== null) {
            setSelectedStudent("");
            setSource("");
            setSeat(null);
        }
    }
    const [availability,setAvailability]=useState<{available:number;total:number;shift:string}|null>(null);
    const [notice,setNotice] = useState(""), [editorDirty,setDirty] = useState(false);
    const setup = useBasicSetupDrafts();
    const [shared, setShared] = useState({ dirty: 0, pending: 0 });
    const [editorVersion, setEditorVersion] = useState(0);
    const approvedLeave = useRef<{ scope: string; pathname: string; operationKey: string | null; resume: () => void } | null>(null);
    const seatDraft = area === "seats" && !!seat;
    const dirty = seatDraft || editorDirty || setup.dirty || shared.dirty > 0;
    const [confirmation, setConfirmation] = useState<{ scope: string; pathname: string; operationKey: string | null; description: string; action: () => void } | null>(null);
    const [navigationNotice, setNavigationNotice] = useState(false);
    const dirtyRef = useRef(false);
    const markDirty = () => { dirtyRef.current = true; setDirty(true); };
    const clean = useCallback(() => { dirtyRef.current = false; setDirty(false); }, []);
    // Browser history can change the route without calling go().
    const [modalPath, setModalPath] = useState(pathname);
    if (modalPath !== pathname) setModalPath(pathname);
    // A temporary transition can block writes while the viewer still has access.
    // A revoked view permission must also close the corresponding portal.
    if (modal && (modalPath !== pathname || !hasBranchCapability(access, modalAccess))) {
        setModal(null);
        setConfirmation(null);
        setDirty(false);
    }
    useEffect(() => { if (!modal) dirtyRef.current = false; }, [modal]);
    const confirmed = useCallback(() => { clean(); setRevision(v=>v+1); }, [clean]);
    const operation = useBasicOperation(ownerKey, access, confirmed);
    const recovery = operation.saved ?? operation.readablePayment;
    const [checking, setChecking] = useState(false);
    const admissionWithoutAccess = operation.saved?.kind === "student" && !hasBranchCapability(access, "studentsView");
    // A read started before revocation must not restore hidden records or reopen a closed recovery.
    const recoveryRead = useRef(0);
    useEffect(() => () => { recoveryRead.current++; }, [access, blocked, pathname, recovery?.key]);
    const pending = operation.pending || checking || shared.pending > 0;
    const can = (capability: BranchCapabilityKey) => !blocked && hasBranchCapability(access,capability);
    const disabled = operation.pending || checking || !!operation.saved || blocked || loading || !!error;
    const selected = data?.allocationStudents.find(s=>s.id===selectedStudent);
    const currentStudent = data?.students.find(s=>s.id===studentId);
    const assignments = activeAllocations(selected);
    const sourceAllocation = assignments.find(row => row.id === source);
    const sourceRows = sourceAllocation ? [sourceAllocation, ...assignments.filter(row =>
        row.id !== source && sourceAllocation.multiShiftId && row.multiShiftId === sourceAllocation.multiShiftId
        && row.seatId === sourceAllocation.seatId,
    )] : [];
    // A refresh can reorder siblings. Keep the chosen ID in both the dropdown and the move request.
    const allocationOptions = assignments.filter((row, i, all) => {
        if (!row.multiShiftId) return true;
        if (sourceRows.includes(row)) return row.id === source;
        return all.findIndex(other => other.multiShiftId === row.multiShiftId && other.seatId === row.seatId) === i;
    });
    const activeShifts = data?.shifts.filter(item => item.status === "ACTIVE") ?? [];
    const currentShift = activeShifts.find(item => item.id === shift) ?? activeShifts[0];
    const activeShift = currentShift?.id ?? "";
    const shiftName = currentShift?.name;
    const seatLocked = disabled || shared.pending > 0 || !can("allocationsManage");
    const sameSeat = sourceAllocation && seat?.seatId === sourceAllocation.seatId && activeShift === sourceAllocation.shiftId;
    // A refresh can remove the selected shift or allocation. Never reuse its
    // seat with the first remaining shift or convert a move into a new booking.
    const staleSource = !!source && (!sourceAllocation || (!!sourceAllocation.multiShiftId && sourceAllocation.shiftId !== activeShift));
    if (data && !loading && (seat && seat.shiftId !== activeShift || staleSource)) {
        setSeat(null);
        if (staleSource) setSource("");
        setNotice(t.owned("The allocation changed. Choose a seat again."));
    }
    // Bundled components may overlap each other. Only compare the student's
    // other seats against the requested times, as the allocation service does.
    const targetShifts = sourceAllocation?.multiShiftId
        ? sourceRows.map(row => row.shift)
        : currentShift ? [currentShift] : [];
    const shiftTaken = assignments.find(row => {
        if (sourceRows.includes(row)) return false;
        const existing = (sourceAllocation ? data?.shifts : activeShifts)?.find(item => item.id === row.shiftId);
        return targetShifts.some(target => row.shiftId === target.id || (existing && timesOverlap(
            parseNullableTime(target.startTime), parseNullableTime(target.endTime),
            parseNullableTime(existing.startTime), parseNullableTime(existing.endTime),
        )));
    });
    const readyToAssign = !loading && !seatLocked && !sameSeat && !shiftTaken && seat?.shiftId === activeShift && !!selected && !!activeShift
        && !staleSource && availability?.shift === activeShift;
    const phones = new Map(area === "seats" && can("studentsView") ? data?.students.map(s => [s.id, s.phone]) : []);
    const sourceIds = sourceRows.map(a=>a.id).join(",");
    const feeRows = data?.payments ?? [];
    const studentFees = (id: string) => feeRows.filter(p=>p.studentId===id);
    const studentBalance = currentStudent ? studentFees(currentStudent.id).reduce((sum, p) => sum + remainingFee(p), 0) : 0;

    useEffect(() => {
        let current = true;
        queueMicrotask(()=>{if(current){setLoading(true);setError("");}});
        loadBasicData(access).then(value => { if(current) setData(value); }).catch(cause => { if(current) { setError(cause instanceof Error ? cause.message : "Unable to load this workspace."); } }).finally(()=>{if(current)setLoading(false);});
        return ()=>{ current=false; };
    }, [access,revision]);
    if (confirmation && (confirmation.scope !== scope || confirmation.pathname !== pathname)) setConfirmation(null);
    function requestConfirmation(description: string, action: () => void) {
        setConfirmation(current => current?.scope === scope && current.pathname === pathname ? current : {
            scope, pathname, operationKey: operation.saved?.key ?? null, description, action,
        });
    }
    function allowNavigation(resume: () => void) {
        if (pending) { setNavigationNotice(true); return false; }
        if (seatDraft || dirtyRef.current || setup.dirtyRef.current || shared.dirty > 0) {
            requestConfirmation(modal?.kind === "student" ? "Leave with unsaved changes? Your student draft is saved for this branch." : "Your edits belong to this branch. Leave without saving?", () => {
                setup.clear();
                setModal(null);
                if (area === "seats") {
                    setSeat(null);
                    setSource("");
                    setSelectedStudent("");
                }
                if (!shared.dirty && !seatDraft) return resume();
                // Replay after the selected seat and any nested draft have cleared.
                approvedLeave.current = { scope, pathname, operationKey: operation.saved?.key ?? null, resume };
                setEditorVersion(version => version + 1);
            });
            return false;
        }
        clean();
        return true;
    }
    useBasicNavigationGuard(allowNavigation, dirty || pending);
    useEffect(() => {
        const leave = approvedLeave.current;
        if (!leave || shared.dirty) return;
        approvedLeave.current = null;
        if (leave.scope === scope && leave.pathname === pathname && leave.operationKey === (operation.saved?.key ?? null)
            && !dirty && !pending && !blocked) leave.resume();
    }, [scope, pathname, operation.saved?.key, pending, blocked, dirty, shared.dirty]);
    useEffect(()=>{onInteractionState?.({dirty:dirty || !!operation.saved,pending});},[dirty,operation.saved,pending,onInteractionState]);
    function go(path: string) {
        const navigate = () => { setModal(null); router.push(path); };
        if (allowNavigation(navigate)) navigate();
    }
    function close() {
        if (pending) return;
        if (dirtyRef.current) { requestConfirmation("Close with unsaved changes?", () => setModal(null)); return; }
        clean(); setModal(null);
    }
    function confirmRequestedAction() {
        if (!confirmation || confirmation.scope !== scope || confirmation.pathname !== pathname || pending || blocked) return;
        setConfirmation(null);
        // A refreshed/replaced recovery request must never be cleared by an old prompt.
        if (confirmation.operationKey !== (operation.saved?.key ?? null)) return;
        clean();
        confirmation.action();
    }
    async function saveStudent(input: StudentInput, chooseSeat: boolean) {
        if(!can("studentsManage") || disabled) return;
        const id = modal?.kind==="student" ? modal.id : undefined;
        const result = await operation.run<StudentListItem>(operation.command(id ? "edit" : "student", "/branches/"+access.branchId+"/students",id ? "PATCH":"POST",{...(id?{id}:{}),...input}));
        if(!result) return;
        sessionStorage.removeItem("basic-student-draft:v1:"+scope+":"+(id??"new"));
        setModal(null); setNotice(t.owned("Student details saved."));
        if(chooseSeat && can("allocationsManage")) {setSelectedStudent(result.id);setSource("");setSeat(null);go(root+"/seats");}
        else go(root+"/students/"+result.id);
    }
    async function changeStatus(date?: string) {
        if(modal?.kind!=="status" || !can("studentsManage") || disabled) return;
        const rejoinedOn = modal.status === "ACTIVE" ? validateStudentRejoiningDate(date) : null;
        if (modal.status === "ACTIVE" && !rejoinedOn) return;
        setNotice("");
        const result=await operation.run<StudentListItem>(operation.command("status","/branches/"+access.branchId+"/students","PATCH",{
            id:modal.id,status:modal.status,dueResolution:"KEEP",...(rejoinedOn ? { rejoinedOn } : {}),
        }));
        if (result) {
            setModal(null);
            setNotice(t.owned(result.status === "INACTIVE" ? "Student left. Enrollment ended."
                : can("allocationsManage") ? "Student reactivated. Choose an available seat and shift." : "Student reactivated."));
        }
    }
    function finishAdmissionReview() {
        requestConfirmation("Close recovery without confirming this admission? Your draft stays saved. Review existing records before submitting it again.", () => {
            operation.clear(); setModal(null); setNotice("");
        });
    }
    async function recordPayment(amount: number, method: "CASH"|"UPI"|"BANK_TRANSFER", ids: string[]) {
        if(!can("paymentsRecord") || disabled || modal?.kind!=="payment") return;
        const command=operation.command("payment","/branches/"+access.branchId+"/collections","POST",{studentId:modal.id,paymentIds:ids,amount,method,reference:"",note:""});
        command.body.idempotencyKey=command.key;
        const receipt=await operation.run<FeeCollectionView>(command);
        if(receipt) setModal({kind:"receipt",receipt});
    }
    function focusAssignment() {
        const student = document.getElementById("bp-assignment-student");
        student?.focus({ preventScroll: true });
        student?.scrollIntoView({ block: "center" });
    }
    function chooseStudent(id: string) {
        if (id === selectedStudent) return;
        const candidate = data?.allocationStudents.find(student => student.id === id);
        setSelectedStudent(id);
        setSource("");
        // A first pick is safe to carry forward only for a known, unseated student.
        if (!selectedStudent && !source && candidate?.seatAllocations && !activeAllocations(candidate).length) return;
        setSeat(null);
    }
    function chooseSource(id: string) {
        if (source === id) return;
        setSource(id);
        setSeat(null);
        const row = assignments.find(a => a.id === id);
        if (row) setShift(row.shiftId);
    }
    function refreshRejectedSeat() {
        // Another operator may have taken the seat or marked it for repair.
        setAvailability(null);
        setRevision(value => value + 1);
    }
    async function assign() {
        if (!readyToAssign || !seat || !selected) return;
        setNotice("");
        const moving=sourceRows.length>0;
        const body={branchId:access.branchId,studentId:selected.id,seatId:seat.seatId,shiftIds:sourceAllocation?.multiShiftId ? sourceRows.map(a=>a.shiftId):[activeShift],
            ...(moving?{allocationIds:sourceRows.map(a=>a.id)}:{}),...(sourceAllocation?.multiShiftId?{multiShiftId:sourceAllocation.multiShiftId}:{})};
        const command = operation.command(moving ? "move" : "assign", moving
            ? "/seat-allocations/" + sourceRows[0].id
            : "/branches/" + access.branchId + "/seat-allocations", moving ? "PATCH" : "POST", body);
        const result = await operation.run<{ current?: boolean }>(command, refreshRejectedSeat);
        if (result) {
            setNotice(t.owned(moving && result.current === false
                ? "This seat change was recorded, but the allocation has changed since. Review the current assignment."
                : "Seat assignment confirmed."));
            setSeat(null);
            setSource("");
        }
    }
    async function recover() {
        const command = recovery;
        if (!command || pending || blocked || admissionWithoutAccess) return;
        const read = ++recoveryRead.current;
        setChecking(true);
        try {
            if (command.kind === "payment") {
                const receipt = await basicRequest<FeeCollectionView | null>(command.url + "?recoveryKey=" + encodeURIComponent(command.key));
                if (read !== recoveryRead.current) return;
                if (receipt) {
                    operation.clear(command);
                    confirmed();
                    setModal({ kind: "receipt", receipt });
                    return;
                }
                if (!can("paymentsRecord")) {
                    operation.setError("No receipt was found. Recording is unavailable with current access.");
                    return;
                }
                const result = await operation.run<FeeCollectionView>(command);
                if (result) setModal({ kind: "receipt", receipt: result });
                return;
            }
            if (command.kind === "move") {
                if (!can("allocationsManage")) return;
                const result = await operation.run<{ current?: boolean }>(command, refreshRejectedSeat);
                if (result) {
                    setSeat(null);
                    setSource("");
                    setModal(null);
                    setNotice(t.owned(result.current === false
                        ? "This seat change was recorded, but the allocation has changed since. Review the current assignment."
                        : "Saved operation confirmed. Current records have been refreshed."));
                }
                return;
            }
            // Legacy writes have no receipt. Read the committed records without replaying them.
            const latest=await loadBasicData(access), body=command.body;
            if (read !== recoveryRead.current) return;
            let found=false;
            const expectedName=validateRequiredText(body.name,"Student name"), expectedPhone=validatePhone(body.phone);
            const phoneMatches=(phone:string|null)=>{const actual=validatePhone(phone);return actual.ok&&expectedPhone.ok&&actual.value===expectedPhone.value;};
            if(command.kind==="student") {
                // This legacy admission endpoint has no operation receipt. Never infer
                // success from an older matching profile, even if every fee also matches.
                const matches=latest.students.filter(s=>expectedName.ok && s.name.toLocaleLowerCase()===expectedName.value.toLocaleLowerCase() && phoneMatches(s.phone));
                setData(latest);setNotice("");setModal({kind:"admission-review",matches});return;
            }
            if (command.kind === "status") {
                const expectedDate = parseStudentRejoiningDate(body.rejoinedOn);
                found = latest.students.some(s => s.id === body.id && s.status === body.status && (s.status === "INACTIVE"
                    ? activeAllocations(s).length === 0
                    : !!expectedDate && !!s.rejoinedOn && new Date(s.rejoinedOn).getTime() === expectedDate.getTime()));
            }
            if(command.kind==="edit") found=latest.students.some(s=>s.id===body.id && expectedName.ok && s.name===expectedName.value && (body.phone===undefined || phoneMatches(s.phone)) && (body.monthlyFee===undefined || s.monthlyFee===body.monthlyFee));
            if(command.kind==="assign") found=activeAllocations(latest.allocationStudents.find(s=>s.id===body.studentId)).some(a=>a.seatId===body.seatId && Array.isArray(body.shiftIds) && body.shiftIds.includes(a.shiftId));
            if (command.kind === "setup") found = matchesBasicSetupUpdate(command, latest);
            setData(latest);
            if(found) {
                if(command.kind==="edit")sessionStorage.removeItem("basic-student-draft:v1:"+scope+":"+String(body.id));
                if(command.kind==="setup") setup.clear(command.url);
                if(command.kind==="assign") {setSeat(null);setSource("");setRevision(v => v + 1);}
                operation.clear();clean();setModal(null);setNotice(t.owned("Saved operation confirmed. Current records have been refreshed."));
            }
            else operation.setError("The result is not confirmed. Review the current records before starting another operation.");
        } catch(cause) {
            if (read === recoveryRead.current) operation.setError(cause instanceof Error?cause.message:"Unable to check the saved operation.");
        } finally { setChecking(false); }
    }
    const visibleAreas = areas.filter(a => hasBranchCapability(access, a.capability));
    const sidebar = <BasicSidebar access={access} area={area} />;
    const pageCapability=area==="setup"?"settingsManage":areas.find(a=>a.key===area)?.capability??({whatsapp:"whatsappView",staff:"staffView",analytics:"analyticsView",ai:"aiUse",attendance:"attendanceView",overdue:"overdueView",renewals:"overdueView","follow-ups":"overdueView",imports:"importView"} as Record<string,BranchCapabilityKey>)[area]??"fullWorkspace";
    const pageDecision = getBranchCapabilityDecision(access, pageCapability);
    const blockedPageReason = pageDecision.reason ?? "This feature requires the Standard plan.";
    const pageAllowed=area==="imports" ? hasBranchCapability(access,"importView") : area==="setup" ? access.permissions.manage_branch : areas.some(a=>a.key===area && hasBranchCapability(access,a.capability));
    const modalStudent=modal?.kind==="student"?data?.students.find(s=>s.id===modal.id):undefined;
    const paymentStudent=modal?.kind==="payment" && hasBranchCapability(access, "studentsView") ? data?.students.find(s=>s.id===modal.id):undefined;
    const retry = error ? <div className="bp-error" role="alert">
        <p>{t.error(error)}</p>
        <button type="button" className="bp-button" onClick={() => setRevision(v => v + 1)}>{t("Retry")}</button>
    </div> : null;
    return <div className="bp-prototype" data-basic-workspace><RouteTitleUpdater basic />
        <a href="#bp-main" className="bp-skip">{t.owned("Skip to content")}</a>
        <BasicRefreshError.Provider value={retry}>
        <div className="bp-app">
        {!compactLayout && <div className="ui-basic-navigation">{sidebar}</div>}
        {compactLayout && <NavigationDrawer open={navigationOpen} onClose={()=>setNavigationOpen(false)} title={t("Branch navigation")} closeLabel={t("Close navigation")} className="max-w-[19rem]">{sidebar}</NavigationDrawer>}
        <div className="bp-workspace">
            <header className="bp-topbar"><button type="button" className="ui-basic-menu" onClick={()=>setNavigationOpen(true)} aria-label={t("Open navigation")} aria-expanded={navigationOpen}><Menu size={20}/></button><WorkspaceSwitcher wrapBranchName/></header>
            <BasicDrafts.Provider value={setShared}>
            <main id="bp-main" tabIndex={-1} aria-busy={loading || pending}>
                {rawArea === "settings" && <BranchWhatsAppAccessNotice decision={getBranchCapabilityDecision(access, "whatsappView")} />}
                {(access.billingExperience?.accessMode === "READ_ONLY" || access.canWrite === false) && <p className="bp-warning" role="status">
                    {t.owned("Records are read-only.")} {access.isOwner && <Link className="underline" href={accountBillingHref(access.organizationId, access.branchId, pathname)}>{t.owned("Manage branch plan")}</Link>}
                </p>}
                {navigationNotice && pending && <p role="status" className="bp-warning">{t.owned("Wait for the current operation to finish.")}</p>}
                {notice && <p role="status" className="bp-notice"><Check size={17}/>{notice}</p>}
                {recovery && !operation.pending && <section role="alert" className="bp-recovery">
                    <strong>{t.owned("An operation needs confirmation")}</strong>
                    {admissionWithoutAccess ? <>
                        <p>{t.owned("You no longer have access to student records. Ask someone with access to check this admission before submitting it again.")}</p>
                        <button className="bp-button bp-button-secondary" disabled={blocked} onClick={finishAdmissionReview}>
                            {t.owned("Close recovery and keep draft")}
                        </button>
                    </> : <>
                        <p>{t.error(operation.error || "Check the saved operation before making another change.")}</p>
                        <button className="bp-button bp-button-secondary" disabled={blocked || pending || (dirty && !operation.saved)} onClick={()=>void recover()}>{t.owned("Check saved operation")}</button>
                    </>}
                    {!["payment","move","student"].includes(recovery.kind) && <button className="bp-text-button" onClick={()=>requestConfirmation("Have you reviewed the current records? Clearing recovery does not undo an operation.", () => { operation.clear(); setModal(null); })}>{t.owned("I reviewed the records")}</button>}
                </section>}
                {operation.error && !recovery && <p className="bp-error" role="alert">{t.error(operation.error)}</p>}
                {!pageAllowed ? <div className="bp-empty"><h1>{access.branchName}</h1><p>{t.owned(blockedPageReason)}</p>{pageDecision.recoveryHref && <Link className="bp-button bp-button-primary" href={pageDecision.recoveryHref}>{t.owned("Manage branch plan")}</Link>}<Link className="bp-button" href={root}>{t.owned("Back to overview")}</Link></div>
                : loading && !data ? <p role="status" className="bp-empty">{t.owned("Loading workspace")}</p>
                : error && !shared.dirty && !shared.pending ? retry
                : data && <>
                    {area==="imports" && <div data-app-design-pilot="workspace" className="min-w-0">{importContent}</div>}
                    {area === "" && <>
                        <div className="bp-page-heading bp-overview-heading">
                            <div>
                                <p className="bp-today">{date(data.summary.today + "T12:00:00", { weekday: "long", day: "numeric", month: "long" })}</p>
                                <h1>{t.owned("Your library overview")}</h1>
                            </div>
                            {can("studentsManage") && <button type="button" className="bp-button bp-button-primary"
                                disabled={disabled} onClick={() => setModal({ kind: "student" })}>
                                <Plus size={18} aria-hidden="true" />{t("Add student")}
                            </button>}
                        </div>
                        <div className="bp-metrics">
                            {can("seatsView") && <div>
                                <span><Armchair size={22} aria-hidden="true" /></span>
                                <dl><dt><Link href={root + "/seats"}>{t.owned("Available seats")}{shiftName && " · " + shiftName}</Link></dt>
                                    <dd>{availability?.shift === activeShift ? <>{availability.available} <small>/ {availability.total}</small></> : "—"}</dd></dl>
                                <ChevronRight size={17} aria-hidden="true" />
                            </div>}
                            {can("studentsView") && data.summary.activeStudents !== null && <div>
                                <span><Users size={22} aria-hidden="true" /></span>
                                <dl><dt><Link href={root + "/students"} onClick={() => setRosterView({ ...initialRoster, status: "ACTIVE" })}>{t("Active students")}</Link></dt>
                                    <dd>{data.summary.activeStudents}</dd></dl>
                                <ChevronRight size={17} aria-hidden="true" />
                            </div>}
                            {can("paymentsView") && data.summary.money && <div>
                                <span><IndianRupee size={22} aria-hidden="true" /></span>
                                <dl><dt><Link href={root + "/fees"}>{t.owned("Fees collected this month")}</Link></dt>
                                    <dd>{money(data.summary.money.collectedThisMonth)}</dd></dl>
                                <ChevronRight size={17} aria-hidden="true" />
                            </div>}
                        </div>
                        {can("seatsView") && <BasicSeatMap onAvailability={setAvailability} branchId={access.branchId}
                            shifts={data.shifts} shiftId={activeShift} selected="" sourceIds="" revision={revision}
                            locked={disabled || !can("allocationsManage")} onShift={setShift}
                            onSeat={choice => {
                                if (!choice) return;
                                setSelectedStudent("");
                                setSource("");
                                setSeat(choice);
                                go(root + "/seats");
                            }} />}
                        {can("settingsManage") && !activeShift && <Link className="bp-button bp-button-secondary" href={root + "/setup"}>
                            <Settings size={18} aria-hidden="true" />{t("Library setup")}
                        </Link>}
                    </>}
                    {area==="students" && !studentId && <>
                        <div className="bp-page-heading bp-roster-heading">
                            <div><h1>{t.owned("Your students")}</h1><p>{data.students.length} {t("Students")}</p></div>
                            <div className="bp-roster-actions">
                                <button type="button" className="bp-button bp-button-primary" disabled={disabled || !can("studentsManage")} onClick={() => setModal({ kind: "student" })}>
                                    <Plus size={18} aria-hidden="true" />{t("Add student")}
                                </button>
                                {hasBranchCapability(access, "studentsView") && <AdmissionDeskButton key={editorVersion} access={access} disabled={disabled} onChanged={() => setRevision(v => v + 1)} />}
                                {can("importView") && <Link className="bp-button bp-button-secondary" href={root + "/onboarding/import"}>
                                    <UploadCloud size={18} aria-hidden="true" />{t.owned("Import students")}
                                </Link>}
                            </div>
                        </div>
                        <BasicRoster students={data.students} fees={can("paymentsView") ? feeRows : undefined}
                            showSeats={can("seatsView")} view={rosterView} onView={setRosterView}
                            onOpen={id => go(root + "/students/" + id)} />
                    </>}
                    {area === "students" && studentId && (currentStudent ? <>
                        <button type="button" className="bp-back" onClick={() => go(root + "/students")}>
                            <ArrowLeft size={17} aria-hidden="true" />{t("All students")}
                        </button>
                        <div className="bp-student-heading">
                            <StudentMark className="bp-avatar bp-avatar-large" name={currentStudent.name} />
                            <div className="bp-student-heading-identity">
                                <h1>{currentStudent.name}</h1>
                                <p className="bp-person-meta">
                                    <span className="bp-phone">{currentStudent.phone || t.owned("No mobile number")}</span>
                                    <span className="bp-student-status" data-status={currentStudent.status}>
                                        {t(currentStudent.status === "ACTIVE" ? "Active" : "Inactive")}
                                    </span>
                                </p>
                            </div>
                            {can("studentsManage") && <div className="bp-student-heading-actions">
                                <button className="bp-button bp-button-secondary" disabled={disabled}
                                    onClick={() => setModal({ kind: "student", id: currentStudent.id })}>{t.owned("Edit details")}</button>
                                <button className={currentStudent.status === "ACTIVE" ? "bp-button bp-button-quiet bp-deactivate" : "bp-button bp-button-primary"}
                                    disabled={disabled} onClick={() => {
                                        setNotice("");
                                        setModal({ kind: "status", id: currentStudent.id, status: currentStudent.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" });
                                    }}>{t.owned(currentStudent.status === "ACTIVE" ? "Mark inactive" : "Reactivate student")}</button>
                            </div>}
                        </div>
                        <div className="bp-detail-grid">
                            {can("seatsView") && <section className="bp-detail-card">
                                <h2><Armchair size={20} aria-hidden="true" />{t("Seats and shifts")}</h2>
                                {activeAllocations(currentStudent).map(row => <div className="bp-seat-line" key={row.id}>
                                    <strong>{row.seat.label}</strong>
                                    <span>{row.shift.name}{row.multiShift && <small>{row.multiShift.name}</small>}</span>
                                </div>)}
                                {!activeAllocations(currentStudent).length && <p>{t("No seat assigned")}</p>}
                                {can("allocationsManage") && currentStudent.status === "ACTIVE" &&
                                    <button className="bp-button bp-button-secondary" disabled={disabled} onClick={() => {
                                        chooseStudent(currentStudent.id);
                                        go(root + "/seats");
                                    }}>{t.owned("Choose or change a seat")}<ArrowRight size={17} aria-hidden="true" /></button>}
                            </section>}
                            {can("paymentsView") && <section className="bp-detail-card">
                                <h2><IndianRupee size={20} aria-hidden="true" />{t("Fees")}</h2>
                                <strong className="bp-profile-balance">{studentBalance ? money(studentBalance) + " " + t("Due") : t.owned("No outstanding dues")}</strong>
                                <div className="bp-rate"><span>{t("Monthly fee")}</span><strong>{money(currentStudent.monthlyFee)}</strong></div>
                                <p>{t.owned("Monthly fees start one month after joining. Changes apply to future dues.")}</p>
                                {studentBalance > 0 && can("paymentsRecord") && <button className="bp-button bp-button-primary" disabled={disabled}
                                    onClick={() => setModal({ kind: "payment", id: currentStudent.id })}>{t.owned("Record payment")}</button>}
                            </section>}
                        </div>
                        <button className="bp-button bp-button-secondary" onClick={() => setModal({ kind: "enrollments", id: currentStudent.id })}>{t("Enrollment history")}</button>
                        {can("paymentsView") && <>
                            <FeeDetails fees={studentFees(currentStudent.id)} />
                            <BasicHistory key={currentStudent.id} branchId={access.branchId} studentId={currentStudent.id}
                                revision={revision} onReceipt={receipt => setModal({ kind: "receipt", receipt })} />
                        </>}
                    </> : <div className="bp-empty">{t.owned("Student not found")}</div>)}
                    {area === "seats" && <>
                        <div className="bp-page-heading bp-seats-heading">
                            <h1>{t("Seats and shifts")}</h1>
                            {can("studentsView") && <Link className="bp-button bp-button-secondary"
                                href={root + "/desk/waiting-list" + (activeShift ? "?shift=" + encodeURIComponent(activeShift) : "")}>
                                {t.owned("Shift waiting list")}
                            </Link>}
                        </div>
                        {phoneLayout && can("allocationsManage") && activeShift && !seat &&
                            <button type="button" className="bp-button bp-student-jump" disabled={disabled}
                                onClick={focusAssignment} aria-controls="bp-assignment">
                                <Users size={18} aria-hidden="true" />
                                {selected?.name ?? t("Choose a student")}<ArrowRight size={18} aria-hidden="true" />
                            </button>}
                        <div className="bp-allocation-layout">
                            <BasicSeatMap key={editorVersion} activeShiftRef={shiftButton} onAvailability={setAvailability}
                                repairDisabled={disabled || shared.pending > 0}
                                onRepairChanged={hasBranchCapability(access, "seatsManage") ? () => setRevision(v => v + 1) : undefined}
                                branchId={access.branchId} shifts={data.shifts} shiftId={activeShift}
                                multiShiftId={sourceAllocation?.multiShiftId ?? undefined} selected={seat?.seatId ?? ""}
                                sourceIds={sourceIds} revision={revision} locked={seatLocked}
                                lockShift={pending || !!operation.saved || !!sourceAllocation?.multiShiftId}
                                onShift={id => {
                                    if (id !== activeShift && !sourceAllocation?.multiShiftId) {
                                        setShift(id);
                                        setSeat(null);
                                    }
                                }}
                                onSeat={setSeat} />
                            {phoneLayout && seat && !seatLocked && (
                                <button type="button" className="bp-button bp-button-primary bp-assignment-jump"
                                    aria-controls="bp-assignment" onClick={focusAssignment}>
                                    <strong>{t("Seat")} {seat.label}</strong>
                                    <span>{selected ? t("Continue") : t("Choose a student")}</span>
                                    <ArrowRight size={18} aria-hidden="true" />
                                </button>
                            )}
                            {hasBranchCapability(access, "allocationsManage") && activeShift && <aside id="bp-assignment" className="bp-assignment" aria-label={t.owned("Seat assignment")}>
                                <h2>{t.owned(sourceAllocation ? "Change seat" : "Assign a seat")}</h2>
                                <AppSelect id="bp-assignment-student" label={t("Student")}
                                    value={selected?.id ?? ""} disabled={seatLocked} onValueChange={chooseStudent}
                                    options={[{ value: "", label: t.owned("Choose a student") }, ...data.allocationStudents.map(s => ({
                                        value: s.id, label: s.name, description: phones.get(s.id) || undefined,
                                    }))]} />
                                {selected && allocationOptions.length > 0 && <AppSelect label={t.owned("Allocation to change")}
                                    value={sourceAllocation?.id ?? ""} disabled={seatLocked} onValueChange={chooseSource}
                                    options={[
                                        { value: "", label: t.owned("Add a shift and keep current seats") },
                                        ...allocationOptions
                                            .map(row => ({ value: row.id, label: row.seat.label + " · " + (row.multiShift?.name ?? row.shift.name) })),
                                    ]} />}
                                {sourceAllocation?.multiShiftId && <p className="bp-subtle">{t.owned("This change keeps every shift in the existing allocation together.")}</p>}
                                {shiftTaken && <p className="bp-subtle" role="status">
                                    {shiftTaken.shiftId === activeShift
                                        ? t.owned("This student already has a seat in this shift. Choose another shift or change the existing seat.")
                                        : t.owned("This student's seat in {shift} overlaps the selected time. Choose another shift or change the existing seat.", { shift: shiftTaken.shift.name })}
                                </p>}
                                {sameSeat && <p className="bp-subtle" role="status">{t.owned("Choose a different seat or shift.")}</p>}
                                {phoneLayout && !seat ? (
                                    <button type="button" className="bp-button bp-button-secondary" disabled={seatLocked} onClick={() => {
                                        shiftButton.current?.focus({ preventScroll: true });
                                        shiftButton.current?.scrollIntoView({ block: "start" });
                                    }}>
                                        <Armchair size={18} aria-hidden="true" />{t("Pick a seat")} · {shiftName}
                                    </button>
                                ) : (
                                    <div className="bp-chosen-seat" aria-live="polite">
                                        <Armchair size={22} aria-hidden="true" />
                                        <strong>{seat ? <>{t("Seat")} {seat.label}</> : t("Pick a seat")}</strong>
                                        <span>{sourceAllocation?.multiShiftId ? sourceRows.map(row => row.shift.name).join(" · ") : shiftName}</span>
                                        {seat && <button type="button" className="bp-text-button" disabled={seatLocked}
                                            onClick={() => setSeat(null)}>{t.owned("Clear seat")}</button>}
                                    </div>
                                )}
                                <button className="bp-button bp-button-primary" disabled={!readyToAssign} onClick={() => void assign()}>
                                    {t.owned(sourceAllocation ? "Change seat" : "Assign seat")}<Check size={17} aria-hidden="true" />
                                </button>
                                {selected && can("paymentsView") && can("studentsView") &&
                                    <button className="bp-text-button" onClick={() => go(root + "/students/" + selected.id)}>
                                        {t.owned("Review student fees")}<ArrowRight size={17} aria-hidden="true" />
                                    </button>}
                            </aside>}
                        </div>
                        {can("settingsManage") && !activeShift && <Link className="bp-button bp-button-secondary" href={root + "/setup"}>{t("Library setup")}</Link>}
                    </>}
                    {area==="fees"&&<><div className="bp-page-heading"><div><h1>{t.owned("Student fees")}</h1></div><button className="bp-button bp-button-secondary" disabled={disabled||!can("paymentsGenerate")} onClick={async()=>{const result=await operation.run(operation.command("setup","/branches/"+access.branchId+"/payments/generate","POST",{}));if(result)setNotice(t.owned("Due fees refreshed."));}}>{t.owned("Refresh due fees")}</button></div>
                        <BasicFees fees={feeRows} students={data.students} collectedThisMonth={data.summary.money?.collectedThisMonth}
                            disabled={disabled || !can("paymentsRecord")} onRecord={id => setModal({kind:"payment", id})}
                            branchId={access.branchId} revision={revision} onReceipt={receipt => setModal({kind:"receipt", receipt})} />
                    </>}
                    {area==="setup"&&<BasicSetup data={data} disabled={disabled||!can("settingsManage")} field={setup.field} onSave={async(url,method,body)=>{
                        if(!can("settingsManage")||disabled)return;
                        const result=await operation.run(operation.command("setup",url,method,body));
                        if(result) { setup.clear(url); setNotice(t.owned("Library setup saved.")); }
                    }}/>}
                </>}
            </main>
            </BasicDrafts.Provider>
        </div></div>
        <nav className="bp-mobile-nav" aria-label={t("Daily navigation")}>{visibleAreas.map(({key,label,icon:Icon})=><Link key={key} href={root+(key?"/"+key:"")} aria-current={area===key?"page":undefined}><Icon size={20} aria-hidden="true"/><span>{t.owned(label)}</span></Link>)}</nav>
        {modal?.kind==="student"&&data&&modal.id&&!modalStudent && <BasicDialog title="Student not found" onClose={close}>{t.owned("Student not found")}</BasicDialog>}
        {modal?.kind==="student"&&data&&(!modal.id || modalStudent)&&<BasicStudentForm key={modal.id??"new"} student={modalStudent} defaultFee={data.branch.defaultFee??0} admissionFee={data.branch.defaultAdmissionFee??0} pending={pending} locked={disabled||!can("studentsManage")} error={operation.error} onSave={(input,next)=>void saveStudent(input,next)} onRecover={recovery?.kind === (modal.id ? "edit" : "student") ?()=>void recover():undefined} onClose={close} scope={scope} canAssign={can("allocationsManage")} onDirtyChange={changed=>changed?markDirty():clean()}/>}
        {modal?.kind==="payment"&&<BasicPaymentForm key={modal.id} name={paymentStudent?.name??feeRows.find(p=>p.studentId===modal.id)?.student?.name??t("Student")} fees={studentFees(modal.id)} pending={pending} locked={disabled||!can("paymentsRecord")} error={operation.error} onRecord={(amount,method,ids)=>void recordPayment(amount,method,ids)} onRecover={recovery?.kind === "payment" ?()=>void recover():undefined} onClose={close} onDirtyChange={changed=>changed?markDirty():clean()}/>}
        {modal?.kind==="status"&&data&&<BasicStudentStatus key={modal.id} name={data.students.find(s=>s.id===modal.id)?.name??t("Student")} status={modal.status} pending={pending} locked={disabled||!can("studentsManage")} error={operation.error} onDirtyChange={changed=>changed?markDirty():clean()} onConfirm={date=>void changeStatus(date)} onRecover={recovery?.kind === "status" ?()=>void recover():undefined} onClose={close}/>}
        </BasicRefreshError.Provider>
        {modal?.kind === "enrollments" && <BasicDialog title="Enrollment history" onClose={close}>
            <StudentEnrollmentHistory key={modal.id} branchId={access.branchId} studentId={modal.id} />
        </BasicDialog>}
        {modal?.kind==="admission-review"&&operation.saved?.kind==="student"&&<BasicAdmissionReview command={operation.saved} matches={modal.matches} onRecord={id=>go(root+"/students/"+id)} onFinish={finishAdmissionReview} onClose={()=>setModal(null)}/>}
        {modal?.kind==="receipt"&&<BasicReceipt branchId={access.branchId} receipt={modal.receipt} onClose={()=>setModal(null)}/>}
        <ConfirmDialog isOpen={!!confirmation && confirmation.scope === scope && confirmation.pathname === pathname}
            title={operation.saved ? "An operation needs confirmation" : "Unsaved changes"}
            description={confirmation?.description ?? ""} confirmText="Continue" variant="warning"
            loading={pending || blocked} onClose={() => setConfirmation(null)} onConfirm={confirmRequestedAction}
            overlayClassName="app-design-pilot-overlay bp-prototype bp-modal-overlay" className="bp-modal-card" />
        {dirty&&<span className="bp-sr-only" role="status">{t.owned("Unsaved changes")}</span>}
    </div>;
}
