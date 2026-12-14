import { AttendanceRequestError } from "./attendance";

export async function memberAttendanceFetch<T>(path: string, body?: unknown): Promise<T> {
    let response: Response;
    let data;
    try {
        response = await fetch(path, { cache: "no-store", ...(body ? { method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body) } : {}) });
        data = await response.json();
    } catch {
        throw new AttendanceRequestError("Connection lost. Retry the same action to confirm its result.", true);
    }
    if (!response.ok) throw new AttendanceRequestError(data?.error ?? "Attendance unavailable", response.status >= 500);
    return data as T;
}
