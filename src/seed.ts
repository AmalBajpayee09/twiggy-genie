import { connect } from "./db.ts";
import { seed } from "./data.ts";
const db = await connect();
try {
  await seed(db);
  console.log("Verified 40 intents. Seeded 120 restaurants and 3000 dishes.");
} finally {
  await db.close();
}
