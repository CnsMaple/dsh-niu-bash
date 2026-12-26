import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as mod from "../lib/index.js";
import { generateNiuSkill, registerNiuSkill } from "../lib/niu-bash/skill.js";

let failed = 0;
const ok = (cond, label, extra = "") => {
  if (cond) console.log("  ✓ " + label);
  else { failed++; console.log("  ✖ " + label + "  " + String(extra).slice(0, 300)); }
};

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const repo = path.resolve(here, "..");
const foundSkills = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === ".git" || e.name === "node_modules") continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (e.name.toLowerCase() === "skill.md") foundSkills.push(p);
  }
})(repo);
ok(foundSkills.length === 0, "仓库内没有任何静态 SKILL.md 文件", JSON.stringify(foundSkills));

const bin = mod.resolveConfig({}, process.env).binPath;
ok(mod.resolveConfig({}, {}).engine === "niu" && typeof bin === "string" && fs.existsSync(bin), "默认 engine=niu 且从 PATH 解析到 niu.exe", bin);

const tmpGen = path.join(os.tmpdir(), "niu-skill-gen-test-" + process.pid);
const gen = generateNiuSkill(bin, tmpGen);
ok(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(gen.name) && gen.description.length > 0, "生成技能名与描述合法: " + gen.name);
ok(fs.existsSync(path.join(gen.skillDir, "references")) && fs.readdirSync(path.join(gen.skillDir, "references")).length >= 4, "references 子文件齐全（在临时生成目录）");

const registry = new Map();
const mockSkills = {
  register(def) {
    if (!def.name || !def.description || typeof def.content !== "string" || !def.resourceBase?.path) throw new Error("invalid runtime skill shape");
    if (registry.has(def.name)) throw new Error("duplicate skill");
    registry.set(def.name, def);
    return () => registry.delete(def.name);
  }
};
const logs = [];
const release = registerNiuSkill({ get: (k) => k === "skills" ? mockSkills : undefined }, bin, (lv, m) => logs.push(lv + ":" + m), { genRoot: tmpGen });
ok(typeof release === "function" && registry.size === 1, "通过 ctx.get('skills').register 完成注册", logs.join(" | "));
const def = registry.values().next().value;
ok(def && fs.existsSync(def.path) && fs.existsSync(path.join(def.resourceBase.path, "references", "quickref.md")), "注册定义含生成 SKILL.md 路径与 resourceBase 目录");
release?.();
ok(registry.size === 0 && !fs.existsSync(tmpGen), "释放时注销技能并删除临时生成目录");

console.log(failed ? "skill-gen：有 " + failed + " 项失败" : "skill-gen：全部通过");
process.exit(failed ? 1 : 0);
