import { z } from "zod";
import { FORM_LIMITS, validateRequiredPhone } from "@/lib/formValidation";

const name = z.string().trim().min(1).max(FORM_LIMITS.nameMax).transform(s => s.replace(/\s+/g, " "));
const phone = z.string().max(26).transform((value, ctx) => {
    const checked = validateRequiredPhone(value);
    if (checked.ok) return checked.value;
    ctx.addIssue({ code: "custom", message: "Enter a valid Indian mobile number." });
    return z.NEVER;
});
export const intakeCode = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const intakeFieldKeys = ["name", "phone", "preference"] as const;
export const changedApplication = "Your changes were not sent. Contact the desk to correct your application.";
export const changedIntakeForm = "The branch updated its form. Reload it before submitting.";
export const intakeFieldLabels = { name: "Student name", phone: "Mobile number", preference: "Preferred shift" } as const;
const fieldMode = z.enum(["required", "optional", "desk"]);
export const intakeFields = z.strictObject({ name: fieldMode, phone: fieldMode, preference: fieldMode })
    .refine(fields => fields.name === "required" || fields.phone === "required",
        "Require a name or mobile number so the desk can identify the applicant.");
export type IntakeFields = z.infer<typeof intakeFields>;
export const defaultIntakeFields: IntakeFields = { name: "required", phone: "required", preference: "optional" };
export function readApplicantFields(form: FormData, fields: IntakeFields) {
    const values: Partial<Record<typeof intakeFieldKeys[number], string>> = {};
    for (const field of intakeFieldKeys) {
        const value = form.get(field)?.toString().trim();
        if (fields[field] === "required" && !value) return { ok: false, error: "Check the form values and try again." } as const;
        if (fields[field] !== "desk" && value) values[field] = value;
    }
    if (values.phone && !validateRequiredPhone(values.phone).ok) {
        return { ok: false, error: "Enter a valid Indian mobile number." } as const;
    }
    return { ok: true, values } as const;
}
const preference = z.string().trim().max(80);
export const reviewedContact = z.strictObject({ name, phone, preference: preference.optional() });
export const publicApplication = z.strictObject({
    code: intakeCode,
    requestKey: z.uuid(),
    revision: z.number().int().positive().optional(),
    name: name.optional(),
    phone: phone.optional(),
    preference: preference.optional(),
});

const id = z.string().min(1).max(100);
const fee = z.number().int().min(0).max(FORM_LIMITS.moneyMax);
export const intakeCommand = z.discriminatedUnion("action", [
    z.strictObject({ action: z.literal("configure"), revision: z.number().int().nonnegative(), fields: intakeFields }),
    z.strictObject({ action: z.literal("publish"), revision: z.number().int().nonnegative() }),
    z.strictObject({ action: z.literal("revoke"), revision: z.number().int().nonnegative() }),
    z.strictObject({ action: z.literal("decline"), id }),
    z.strictObject({ action: z.literal("deferSeat"), id }),
    z.strictObject({ action: z.literal("approve"), id, monthlyFee: fee, admissionFee: fee,
        seating: z.enum(["choose", "defer"]), contact: reviewedContact.optional() }),
    z.strictObject({ action: z.literal("seat"), id, seatId: id, shiftIds: z.array(id).min(1).max(FORM_LIMITS.shiftsMax),
        multiShiftId: id.optional() }),
]);
export type IntakeCommand = z.infer<typeof intakeCommand>;
export type ApplicationInput = z.infer<typeof publicApplication>;

export type ApplicationRow = {
    id: string; name: string; phone: string | null; preference: string | null; studentId: string | null;
    status: "PENDING" | "NEEDS_SEAT"; possibleMatches: string[];
};
export type IntakeDesk = {
    link: { code: string | null; revision: number; fields: IntakeFields } | null;
    rows: ApplicationRow[]; nextCursor: string | null; defaultFee: number; defaultAdmissionFee: number;
};
