import { connect } from "./db.ts";
import { createApp } from "./app.ts";
const db = await connect();
await db.query("select id from orders limit 1");
await db.query("select id from parties limit 1");
if (
  process.env.GENIE_MODEL === "groq" &&
  !process.env.GROQ_API_KEY &&
  process.env.SMOL_ENABLED !== "1"
)
  throw Error("Missing GROQ_API_KEY");
const server = createApp(db).listen(
  Number(process.env.PORT || 4174),
  process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1",
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => {
    const deadline = setTimeout(() => server.closeAllConnections(), 5000);
    deadline.unref();
    server.close(() => {
      clearTimeout(deadline);
      void db.close();
    });
  });
