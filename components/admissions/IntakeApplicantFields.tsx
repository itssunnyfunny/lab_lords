import { intakeFieldKeys, intakeFieldLabels, type IntakeFields } from "@/lib/admissionIntake";
import { FORM_LIMITS } from "@/lib/formValidation";
import { formControlClass } from "@/components/ui/formSurface";

export const intakeControl = `${formControlClass} mt-1 block min-h-11 w-full min-w-0 px-3 py-2`;

export function IntakeApplicantFields({ fields, t, readOnly = false }: {
    fields: IntakeFields; t: (key: string) => string; readOnly?: boolean;
}) {
    return <>{intakeFieldKeys.map(key => {
        if (fields[key] === "desk") return null;
        const required = fields[key] === "required";
        return <label key={key} className="ui-intake-field block">{t(intakeFieldLabels[key])} <span className="text-sm font-normal text-textSecondary">({t(required ? "Required" : "Optional")})</span>
            <input className={intakeControl} name={key} required={required} readOnly={readOnly} type={key === "phone" ? "tel" : "text"}
                autoComplete={key === "name" ? "name" : key === "phone" ? "tel" : "off"}
                maxLength={key === "name" ? FORM_LIMITS.nameMax : key === "phone" ? 26 : 80} />
        </label>;
    })}</>;
}
