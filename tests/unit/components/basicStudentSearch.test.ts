import { describe, expect, it } from "vitest";
import { matchesStudentSearch } from "@/components/basic/studentSearch";

describe("Basic student and fee search", () => {
    const students = [
        { name: "Aarav", phone: "+91 98765 43210" },
        { name: "Ravi", phone: "9198765432" },
        { name: "Meera", phone: null },
    ];

    it.each(["09876543210", "0 98765-43210", "9876543210", "919876543210", "+91 (98765) 43210"])(
        "finds a formatted contact by %s",
        query => expect(students.filter(matchesStudentSearch(query))).toEqual([students[0]]),
    );

    it("does not match the country code as part of a different full mobile number", () => {
        expect(students.filter(matchesStudentSearch("09198765432"))).toEqual([students[1]]);
    });

    it("keeps partial digits, name searches and clearing available", () => {
        expect(students.filter(matchesStudentSearch("210"))).toEqual([students[0]]);
        expect(students.filter(matchesStudentSearch("  MEEra "))).toEqual([students[2]]);
        expect(students.filter(matchesStudentSearch("Meera 210"))).toEqual([]);
        expect(students.filter(matchesStudentSearch(" "))).toEqual(students);
    });
});
