import { worksheet } from "./import-mapping-cases";

// Reserved for independently checking a preselected model and prompt.
export const IMPORT_CONFIRMATION_CASES = [
    worksheet("desk-renewal-register", "confirmation", [
        ["Member Name", "student.name", "Sample Reader L", "Sample Reader W"],
        ["Member Contact Number", "student.phone", "2025550131", "2025550132"],
        ["Rent", "student.monthlyFee", "1050", "980"],
        ["Table No.", "seat.label", "C-4", "C-7"],
        ["Slot", "shift.name", "First sitting", "Second sitting"],
    ], ["Sample Reader L", "2025550131"]),

    worksheet("bilingual-reception-card", "confirmation", [
        ["पाठक का पूरा Name", "student.name", "नमूना पाठक क", "नमूना पाठक घ"],
        ["संपर्क / Student Phone", "student.phone", "2025550133", "2025550134"],
        ["Joined दिनांक", "student.joinedAt", "18/08/2026", "24/08/2026"],
        ["Guardian का Name", "ignore", "नमूना पालक क", "नमूना पालक घ"],
        ["फॉर्म क्रमांक", "ignore", "REG-DEMO-X", "REG-DEMO-V"],
    ], ["नमूना पाठक", "नमूना पालक", "2025550133", "REG-DEMO"]),

    worksheet("weekly-counter-collections", "confirmation", [
        ["Student", "student.name", "Demo Visitor C", "Demo Visitor D"],
        ["Fees (monthly rate)", "student.monthlyFee", "₹1,450", "₹1,100"],
        ["Paid amount this visit", "payment.amount", "₹450", "₹620"],
        ["Previous due amount", "ignore", "₹210", "₹120"],
        ["Mode of payment", "payment.method", "Cash", "UPI"],
    ], ["Demo Visitor C"]),

    worksheet("archive-cross-index", "confirmation", [
        ["Candidate Name", "student.name", "Synthetic Reader F", "Synthetic Reader U"],
        ["Intake origin", "ignore", "intake-one@example.invalid", "intake-two@example.invalid"],
        ["https://files.example.invalid/private-drawer", "ignore", "BOX-DEMO-Q", "BOX-DEMO-P"],
        ["Internal folder ref", "ignore", "FILE-K-51", "FILE-K-52"],
        ["Filed by", "ignore", "Test Clerk K", "Test Clerk P"],
    ], ["Synthetic Reader F", "example.invalid", "private-drawer", "BOX-DEMO", "FILE-K", "Test Clerk"]),

    worksheet("reading-room-hours", "confirmation", [
        ["Shift title", "shift.name", "First sitting", "Late sitting"],
        ["Start of shift", "shift.startTime", "05:45", "13:15"],
        ["Shift end (local time)", "shift.endTime", "09:45", "17:15"],
        ["Available seats count", "ignore", "7", "12"],
        ["Key handover time", "ignore", "05:40", "13:10"],
    ]),
];
