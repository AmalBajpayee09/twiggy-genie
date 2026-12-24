import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { relative, resolve } from "node:path";
import { writeFile, readFile } from "node:fs/promises";
import { binary, obtain } from "./weights.mjs";

export const enabled =
  ["groq", "smol"].includes(process.env.GENIE_MODEL) &&
  process.env.GENIE_BACKUP !== "off";
const manifest = ".local/llm/backup.json";
export async function prepare() {
  const model = await obtain(
    "smol.gguf",
    "https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/09816acd5d99df7be770d85ea30822623dab342c/SmolLM2-135M-Instruct-Q4_0.gguf",
    "bcc3af2849ad6095af57e9b5cd43775256efdc66e306acb529172f92d0c04b03",
  );
  const exe = await binary();
  // The build and runtime may use different absolute directories.
  await writeFile(
    manifest,
    JSON.stringify({
      model: relative(process.cwd(), model),
      exe: relative(process.cwd(), exe),
    }),
  );
}
export async function start() {
  const { exe, model } = JSON.parse(await readFile(manifest, "utf8"));
  let stopping = false,
    child,
    attempts = 0;
  function stop() {
    stopping = true;
    child?.kill("SIGTERM");
  }
  process.once("exit", stop);
  async function launch() {
    if (stopping) return;
    const proc = spawn(
      resolve(exe),
      [
        "-m",
        resolve(model),
        "--alias",
        "smol",
        "-c",
        "768",
        "-b",
        "128",
        "-ub",
        "128",
        "--parallel",
        "1",
        "-t",
        "1",
        "-tb",
        "1",
        "--host",
        "127.0.0.1",
        "--port",
        "8492",
        "--no-webui",
        "-cram",
        "0",
        "--no-warmup",
      ],
      {
        env: { PATH: process.env.PATH, LANG: "C.UTF-8", OMP_NUM_THREADS: "1" },
        stdio: "ignore",
      },
    );
    child = proc;
    let closed = false;
    function restart() {
      if (closed) return;
      closed = true;
      if (stopping) return;
      console.warn("Local inference exited. Retrying with backoff.");
      setTimeout(
        () => void launch(),
        Math.min(60000, 2000 * 2 ** Math.min(attempts++, 5)),
      ).unref();
    }
    proc.once("error", restart);
    proc.once("exit", restart);
    for (let i = 0; i < 60 && !closed; i++) {
      try {
        const response = await fetch("http://127.0.0.1:8492/health", {
          signal: AbortSignal.timeout(500),
        });
        await response.body?.cancel();
        if (response.ok && !closed) {
          console.info("SmolLM2 ready on loopback");
          attempts = 0;
          return;
        }
      } catch {}
      await wait(150);
    }
    if (!closed) proc.kill();
  }
  await launch();
  return stop;
}
