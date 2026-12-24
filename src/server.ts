import { pathToFileURL } from "node:url";
import { connect } from "./db.ts";
import { createApp } from "./app.ts";
export async function serve(warming?: Promise<() => void>) {
  const db = await connect();
  if (process.env.NODE_ENV === "production") {
    const { seed } = await import("./data.ts");
    for (let attempt = 0; ; attempt++) {
      try {
        const changed = await seed(db, true);
        console.info(
          changed ? "Seeded verified catalogue" : "Reused catalogue version",
        );
        break;
      } catch (e) {
        if (
          attempt >= 2 ||
          !(e instanceof Error) ||
          !/connection|timeout|ECONNRESET|ETIMEDOUT/i.test(e.message)
        )
          throw e;
        await new Promise((resolve) =>
          setTimeout(resolve, 500 * (attempt + 1)),
        );
      }
    }
  }
  await db.query("select id from orders limit 1");
  await db.query("select id from parties limit 1");
  if (
    process.env.GENIE_MODEL === "groq" &&
    !process.env.GROQ_API_KEY &&
    process.env.SMOL_ENABLED !== "1"
  )
    throw Error("Missing GROQ_API_KEY");
  const stopModel = await warming;
  const server = createApp(db).listen(
    Number(process.env.PORT || 4174),
    process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1",
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => {
      stopModel?.();
      const deadline = setTimeout(() => server.closeAllConnections(), 5000);
      deadline.unref();
      server.close(() => {
        clearTimeout(deadline);
        void db.close();
      });
    });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await serve();
