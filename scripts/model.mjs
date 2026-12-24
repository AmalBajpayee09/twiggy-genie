import { spawn } from "node:child_process";
import { obtain, binary } from "./weights.mjs";
const exe = await binary();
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
