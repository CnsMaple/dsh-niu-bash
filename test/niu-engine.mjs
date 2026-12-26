
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import * as mod from "../lib/index.js";
import { buildDirectArgv, runFlashSh } from "../lib/niu-bash/standby.js";

let failed = 0;
const ok = (cond, label, extra = "") => {
  if (cond) console.log("  ✓ " + label);
  else { failed++; console.log("  ✖ " + label + "  " + String(extra).slice(0, 400)); }
};

function findNiu() {
  if (process.env.NIU_TEST_BIN) return process.env.NIU_TEST_BIN;
  for (const dir of (process.env.PATH || "").split(path.delimiter)) {
    if (!dir) continue;
    const p = path.join(dir, "niu.exe");
    try { if (fs.statSync(p).isFile()) return p; } catch {}
  }
  throw new Error("niu.exe not found on PATH; set NIU_TEST_BIN");
}
const bin = findNiu();

// Config schema & resolveConfig
ok(mod.validateConfig({ engine: "niu" }).issues === undefined, "engine=niu 通过校验");
ok(mod.validateConfig({ engine: "zsh" }).issues?.length === 1, "未知 engine 被拒绝");
ok(mod.validateConfig({ engine: "" }).value?.engine === "niu", "空字符串 engine 回落默认 flash-sh");
ok(mod.resolveConfig({ binPath: bin }, {}).engine === "niu", "binPath 指向 niu.exe 时自动识别 niu 引擎");
ok(mod.resolveConfig({ binPath: bin, engine: "flash-sh" }, {}).engine === "flash-sh", "显式指定 engine=flash-sh 优先于文件名推断");
ok(mod.resolveConfig({ engine: "flash-sh" }, { DSH_FL_BASH_ENGINE: "niu" }).engine === "niu", "环境变量 DSH_FL_BASH_ENGINE 覆盖 config");

// argv shape
const argv = buildDirectArgv(bin, "echo hi $((1+1))", 1000, "niu");
ok(argv[0] === bin && argv[1] === "--norc" && argv[2] === "--ec" && Buffer.from(argv[3], "base64").toString("utf8") === "echo hi $((1+1))", "buildDirectArgv niu 走 --norc --ec UTF-8 base64");
const argvFs = buildDirectArgv("flash-sh.exe", "echo hi", 1500, "flash-sh");
ok(argvFs[1] === "--timeout" && argvFs[2] === "1.5" && argvFs[3] === "-c", "buildDirectArgv flash-sh 保持原 argv");

// Real execution
const complex = [
  "printf '%s\\n' 'single '\"'\"'double\" $dollar \\back' \"双引号\"",
  "echo math=$((6*7)) unicode=中文🎉",
  "echo 'line1\\nline2' > /tmp/niu-eng-note.txt && cat /tmp/niu-eng-note.txt && rm /tmp/niu-eng-note.txt"
].join("\n");
const r1 = await runFlashSh(bin, { engine: "niu", command: complex, cwd: os.tmpdir(), timeoutMs: 10000, maxOutputBytes: 10000 });
ok(r1.exitCode === 0 && !r1.timedOut, "复杂引号与变量命令 exit 0", JSON.stringify(r1));
ok(r1.stdout.includes('single \'double" $dollar \\back') && r1.stdout.includes("math=42 unicode=中文🎉") && r1.stdout.includes("line1\\nline2"), "stdout 原样无转义破坏", JSON.stringify(r1.stdout));

const r2 = await runFlashSh(bin, { engine: "niu", command: "exit 7", cwd: os.tmpdir(), timeoutMs: 5000, maxOutputBytes: 1000 });
ok(r2.exitCode === 7 && !r2.timedOut, "非零退出码 exitCode=7 透传", JSON.stringify(r2));

// GNU cp real behavior
const tmpD = fs.mkdtempSync(path.join(os.tmpdir(), "niu-cp-"));
const srcF = path.join(tmpD, "a.txt"), dstF = path.join(tmpD, "sub", "b.txt");
fs.writeFileSync(srcF, "payload-123");
fs.mkdirSync(path.dirname(dstF));
const r3 = await runFlashSh(bin, { engine: "niu", command: 'cp "' + srcF.replace(/\\/g, "/") + '" "' + dstF.replace(/\\/g, "/") + '" && sha256sum "' + dstF.replace(/\\/g, "/") + '"', cwd: tmpD, timeoutMs: 10000, maxOutputBytes: 5000 });
const wantSha = crypto.createHash("sha256").update("payload-123").digest("hex");
ok(r3.exitCode === 0 && fs.existsSync(dstF) && r3.stdout.toLowerCase().includes(wantSha), "niu 真实 GNU cp 与 sha256sum 正常", JSON.stringify(r3));
fs.rmSync(tmpD, { recursive: true, force: true });

// Timeout kills tree and marks timedOut
const t0 = Date.now();
const r4 = await runFlashSh(bin, { engine: "niu", command: "sleep 30", cwd: os.tmpdir(), timeoutMs: 500, maxOutputBytes: 2000 });
const dt = Date.now() - t0;
ok(r4.timedOut === true && dt < 6000, "超时由插件 guard 杀树并 timedOut=true（耗时 " + dt + "ms）", JSON.stringify(r4));

// AbortSignal cancellation
const ac = new AbortController();
setTimeout(() => ac.abort(), 200);
const t1 = Date.now();
const r5 = await runFlashSh(bin, { engine: "niu", command: "sleep 30", cwd: os.tmpdir(), timeoutMs: 15000, signal: ac.signal, maxOutputBytes: 2000 });
ok(!r5.timedOut && Date.now() - t1 < 6000 && /cancelled/.test(r5.error || "") , "AbortSignal 取消生效（耗时 " + (Date.now() - t1) + "ms）", JSON.stringify(r5));

console.log(failed ? "niu-engine：有 " + failed + " 项失败" : "niu-engine：全部通过");
process.exit(failed ? 1 : 0);
