// Next.js server start hole ekbar cholbe -> background scheduler chalu kore
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.SCHEDULER_ENABLED !== "false") {
    const { startScheduler } = await import("./lib/scheduler");
    startScheduler();
  }
}
