// Vite has no Next server action boundary. Never load branch auth or Prisma into the browser pilot.
export async function changeSeatRepair() {
    return { ok: false as const, message: "Seat repairs are unavailable in the visual test preview." };
}
