type DeskControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** Only editable fields in desk mutation forms can hold a draft. Read their
 * current values on branch switch so resets and reverted edits take effect. */
export function hasUnsavedDeskForm(root: ParentNode | null) {
    if (!root) return false;
    const controls = root.querySelectorAll<DeskControl>(
        "form[data-desk-mutation] :is(input:not([type=hidden]), textarea, select)",
    );
    return Array.from(controls).some(control => {
        if ("options" in control) {
            const options = Array.from(control.options);
            if (control.multiple) return options.some(option => option.selected !== option.defaultSelected);
            const initial = options.findLast(option => option.defaultSelected) ?? options.find(option => !option.disabled);
            return control.value !== (initial?.value ?? "");
        }
        if ("checked" in control && (control.type === "checkbox" || control.type === "radio")) {
            return control.checked !== control.defaultChecked;
        }
        // Controlled calendar inputs update defaultValue as the user edits.
        return control.value !== (control.dataset?.deskInitial ?? control.defaultValue);
    });
}
