import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

/** Parse SKILL.md frontmatter (name/description + simple folded lines) and markdown body. */
export function parseSkillMd(raw) {
  const text = String(raw).replace(/^\uFEFF/, "");
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!m) return null;
  const meta = {};
  let lastKey = null;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/);
    if (kv) { meta[kv[1]] = kv[2].trim(); lastKey = kv[1]; }
    else if (lastKey && /^\s+\S/.test(line)) meta[lastKey] += " " + line.trim();
  }
  if (!meta.name || !meta.description || !m[2].trim()) return null;
  return { name: meta.name, description: meta.description, body: m[2].trim() };
}

/** Run "niu skill install --target <rootDir>" and read the generated bundle from disk. */
export function generateNiuSkill(bin, rootDir) {
  fs.rmSync(rootDir, { recursive: true, force: true });
  const r = spawnSync(bin, ["skill", "install", "--target", rootDir], {
    encoding: "utf8", timeout: 20000, windowsHide: true, maxBuffer: 4 * 1024 * 1024,
  });
  if (r.error || r.status !== 0) {
    throw new Error("niu skill install failed: " + String(r.error?.message || r.stderr || r.stdout || ("exit " + r.status)).slice(0, 300));
  }
  let skillDir = path.join(rootDir, "niubash");
  let skillMd = path.join(skillDir, "SKILL.md");
  if (!fs.existsSync(skillMd)) {
    for (const e of fs.readdirSync(rootDir, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const cand = path.join(rootDir, e.name, "SKILL.md");
      if (fs.existsSync(cand)) { skillDir = path.dirname(cand); skillMd = cand; break; }
    }
  }
  const raw = fs.readFileSync(skillMd, "utf8");
  const parsed = parseSkillMd(raw);
  if (!parsed) throw new Error("generated SKILL.md missing valid name/description/body");
  return { name: parsed.name, description: parsed.description, content: parsed.body, raw, skillMd, skillDir };
}

/** Register the niu-generated skill into DSH runtime skill registry; returns release disposer. */
export function registerNiuSkill(ctx, bin, log = () => {}, opts = {}) {
  const skills = opts.skills ?? (typeof ctx?.get === "function" ? ctx.get("skills") : undefined) ?? ctx?.skills;
  if (!skills || typeof skills.register !== "function") {
    log("warn", "skills service unavailable; dynamic niu skill skipped");
    return null;
  }
  const genRoot = opts.genRoot ?? path.join(os.tmpdir(), "dsh-niu-bash-skill-" + process.pid);
  try {
    const gen = generateNiuSkill(bin, genRoot);
    const dispose = skills.register({
      name: gen.name,
      description: gen.description,
      content: gen.content,
      source: "bundled",
      path: gen.skillMd,
      resourceBase: { kind: "directory", path: gen.skillDir },
    });
    log("info", "niu skill registered from live binary: " + gen.name + " (generated at " + gen.skillMd + ")");
    let released = false;
    return () => {
      if (released) return;
      released = true;
      try { if (typeof dispose === "function") dispose(); else if (dispose && typeof dispose.dispose === "function") dispose.dispose(); } catch {}
      try { fs.rmSync(genRoot, { recursive: true, force: true }); } catch {}
    };
  } catch (error) {
    log("warn", "failed to generate/register niu skill: " + String(error?.message || error));
    try { fs.rmSync(genRoot, { recursive: true, force: true }); } catch {}
    return null;
  }
}
