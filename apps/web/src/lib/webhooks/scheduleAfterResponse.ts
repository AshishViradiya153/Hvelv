import "server-only";

export async function scheduleAfterResponse(
  work: () => Promise<void>,
): Promise<void> {
  try {
    const { after } = await import("next/server");
    after(async () => {
      try {
        await work();
      } catch (error) {
        console.error("[scheduleAfterResponse] background work failed", error);
      }
    });
  } catch {
    await work();
  }
}
