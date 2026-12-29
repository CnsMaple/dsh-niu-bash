import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { apply, name } from "../lib/index.js";

assert.equal(name, "dsh-niu-bash");
fs.mkdirSync(path.join(os.tmpdir(), "dsh"), { recursive: true });
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "dsh", "niu-bridge-test-"));
const fakeNiu = path.join(tempRoot, "niu.exe");
fs.writeFileSync(fakeNiu, "shim-target");
const savedPath = process.env.PATH;
const savedPathAlt = process.env.Path;
const savedHome = process.env.DSH_HOME;
const effectCleanups = [];
const listeners = new Map();
const guards = [];
let restrictCount = 0;
let disposedRestricts = 0;
const makeTools = () => ({
  restrict: ({ deny }) => { if (deny.includes("pwsh")) restrictCount++; return () => { disposedRestricts++; }; },
});
const rootTools = makeTools();
rootTools.guard = (fn) => { guards.push(fn); return () => { const i = guards.indexOf(fn); if (i >= 0) guards.splice(i, 1); }; };
const mkAgent = () => { const t = makeTools(); return { ctx: { get: (n) => n === "tools" ? t : undefined } }; };
const existing = mkAgent();
const created = mkAgent();
const ctx = {
  get: (n) => n === "tools" ? rootTools : n === "agents" ? { list: () => [existing] } : undefined,
  effect: (fn) => { effectCleanups.push(fn()); },
  on: (event, fn) => { listeners.set(event, fn); return () => { listeners.delete(event); }; },
};

try {
  process.env.PATH = "C:\\bin\\other";
  process.env.Path = process.env.PATH;
  process.env.DSH_HOME = tempRoot;
  apply(ctx, { binPath: fakeNiu });
  const shimDir = path.join(tempRoot, "dsh-runtimes", "niu-bash-shim");
  const bashExe = path.join(shimDir, "bash.exe");
  assert.equal(fs.statSync(bashExe).size, "shim-target".length, "creates bash.exe hardlink to Niubash");
  assert.equal(path.resolve(process.env.PATH.split(path.delimiter)[0]), path.resolve(shimDir), "prepends shim dir to PATH");
  assert.equal(restrictCount, 2, "restricts pwsh on root registry and existing agent");
  listeners.get("agent/created")({ agent: created });
  assert.equal(restrictCount, 3, "restricts pwsh on newly created agent");
  assert.equal(guards[0]({ name: "pwsh" }), "pwsh is disabled; use the bash tool instead");
  assert.equal(guards[0]({ name: "bash" }), undefined);
  for (const cleanup of effectCleanups.splice(0)) cleanup();
  assert.equal(process.env.PATH, "C:\\bin\\other", "restores original PATH on cleanup");
  assert.equal(disposedRestricts, 3, "disposes every pwsh restriction");
  assert.equal(listeners.size, 0, "removes agent listener");
  assert.equal(guards.length, 0, "removes guard");
} finally {
  for (const cleanup of effectCleanups.splice(0)) cleanup();
  process.env.PATH = savedPath;
  process.env.Path = savedPathAlt;
  if (savedHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = savedHome;
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
console.log("dsh-niu-bash bridge tests passed");
