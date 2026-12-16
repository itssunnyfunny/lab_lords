type DeskControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** Read the live form so resets and reverted edits take effect. Pickers with
 * no editable form control expose their current selection via data-desk-dirty. */
export function hasUnsavedDeskForm(root: ParentNode | null) {
    if (!root) return false;
    if (root.querySelector("form[data-desk-mutation] [data-desk-dirty]")) return true;
    const controls = root.querySelectorAll<DeskControl>(
        "form[data-desk-mutation] :is(input:not([type=hidden]), textarea, select):not([data-workspace-filter], [data-workspace-filter] *)",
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
        // Controlled inputs can update defaultValue as the user edits.
        return control.value !== (control.dataset?.deskInitial ?? control.defaultValue);
    });
}
