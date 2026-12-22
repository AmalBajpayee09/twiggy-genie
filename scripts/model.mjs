// Local-only Qwen service. Download into ignored storage and verify before unpacking.
import { createHash } from "node:crypto";
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
} from "node:fs";
import { join, resolve, basename } from "node:path";
import { pipeline } from "node:stream/promises";
import { execFileSync, spawn } from "node:child_process";
const dir = resolve(".local/llm");
mkdirSync(dir, { recursive: true });
async function obtain(name, url, digest) {
  const file = join(dir, name);
  async function verified(f) {
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(f)) hash.update(chunk);
    return hash.digest("hex") === digest;
  }
  if (existsSync(file) && (await verified(file))) return file;
  console.info("Downloading", name);
  const res = await fetch(url, { signal: AbortSignal.timeout(900000) });
  if (!res.ok) throw Error("Download failed " + res.status);
  const tmp = file + ".part";
  await pipeline(res.body, createWriteStream(tmp));
  if (!(await verified(tmp))) {
    rmSync(tmp);
    throw Error("Checksum failed for " + name);
  }
  renameSync(tmp, file);
  return file;
}
const builds = {
  "linux-x64": [
    "ubuntu-x64.tar.gz",
    "a79703e45849a71f647f74d1613586ec6fe04e7285b4bf5de15fd47ec16e1047",
  ],
  "win32-x64": [
    "win-cpu-x64.zip",
    "c896b0746d087fa1ba0f69546e205f07a852f8fc547cfb453a6ddb941fc928fb",
  ],
  "darwin-arm64": [
    "macos-arm64.tar.gz",
    "11b2bbb473f24cc1a78e45b7545a5bb7767e48c45560ddbedb0e5028a7423805",
  ],
};
let exe = process.env.LLAMA_SERVER_BIN;
if (!exe) {
  const target = builds[process.platform + "-" + process.arch];
  if (!target)
    throw Error("Set LLAMA_SERVER_BIN to your llama-server executable");
  const name = "llama-b13599-bin-" + target[0];
  const archive = await obtain(
    name,
    "https://github.com/ggml-org/llama.cpp/releases/download/b13599/" + name,
    target[1],
  );
  const bin = join(dir, "b13599");
  mkdirSync(bin, { recursive: true });
  execFileSync("tar", ["-xf", archive, "-C", bin]);
  const entry = readdirSync(bin, { recursive: true }).find((f) =>
    /^llama-server(\.exe)?$/.test(basename(f)),
  );
  if (!entry) throw Error("llama-server missing");
  exe = join(bin, entry);
}
const model = await obtain(
  "qwen.gguf",
  "https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q8_0.gguf",
  "9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031",
);
const child = spawn(
  exe,
  [
    "-m",
    model,
    "--alias",
    "qwen3",
    "--reasoning",
    "off",
    "-c",
    "4096",
    "--parallel",
    "1",
    "-t",
    "5",
    "--host",
    "127.0.0.1",
    "--port",
    "8491",
  ],
  { stdio: "inherit" },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => child.kill(signal));
child.on("exit", (code) => {
  process.exitCode = code ?? 0;
});
