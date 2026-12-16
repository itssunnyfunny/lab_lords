type StudentContact = { name: string; phone?: string | null };

export function matchesStudentSearch(query: string) {
    const term = query.trim().toLocaleLowerCase();
    const digits = /^[+\d\s()-]+$/.test(term)
        ? term.replace(/\D/g, "").replace(/^(?:0|91)(?=\d{10}$)/, "")
        : "";
    return ({ name, phone }: StudentContact) => {
        if (!term || name.toLocaleLowerCase().includes(term)) return true;
        if (!digits || !phone) return false;
        const stored = phone.replace(/\D/g, "");
        // A full mobile number must match the subscriber digits, never part of the country code.
        return digits.length === 10 ? stored.endsWith(digits) : stored.includes(digits);
    };
}
