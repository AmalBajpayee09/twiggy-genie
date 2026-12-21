import { connect } from "./db.ts";
import { createApp } from "./app.ts";
const db = await connect();
await db.query("select id from restaurants limit 1");
const server = createApp(db).listen(
  Number(process.env.PORT || 4174),
  process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1",
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => server.close(() => void db.close()));
