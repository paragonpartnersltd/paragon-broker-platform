import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(process.cwd());
const zipPath = resolve(root, "paragon-os.zip");
const tarPath = resolve(root, "paragon-os.tar.gz");

if (existsSync(zipPath)) {
  console.error("paragon-os.zip already exists. Delete it first if you want to regenerate.");
  process.exit(1);
}

if (existsSync(tarPath)) {
  console.error("paragon-os.tar.gz already exists. Delete it first if you want to regenerate.");
  process.exit(1);
}

const args = [
  "-czf",
  "paragon-os.tar.gz",
  "--exclude=node_modules",
  "--exclude=**/node_modules",
  "--exclude=*.zip",
  "--exclude=*.tar.gz",
  "--exclude=artifacts/paragon/dist",
  "--exclude=artifacts/api-server/dist",
  "--exclude=artifacts/mockup-sandbox/dist",
  "--exclude=.git",
  ".",
];

const child = spawn("tar", args, { stdio: "inherit" });

child.on("exit", (code) => {
  if (code === 0) {
    console.log("Created paragon-os.tar.gz");
  }
  process.exit(code ?? 1);
});