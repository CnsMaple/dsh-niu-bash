// Bridge official dsh-tool-bash to Niubash via a bash.exe shim on PATH.
import fs from "node:fs";
import path from "node:path";

function resolveNiu(config = {}) {
  const explicit = config.binPath || process.env.DSH_NIU_BASH_BIN;
  if (explicit) return path.resolve(explicit);
  for (const dir of String(process.env.PATH || process.env.Path || "").split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, "niu.exe");
    try { if (fs.statSync(candidate).isFile()) return candidate; } catch {}
  }
  throw new Error("dsh-niu-bash: niu.exe not found on PATH; set config.binPath or DSH_NIU_BASH_BIN");
}

export const name = "dsh-niu-bash";

export function apply(ctx, config = {}) {
  const niu = resolveNiu(config);
  const home = process.env.DSH_HOME || path.join(process.env.USERPROFILE || "", ".dsh");
  const shimDir = path.join(home, "dsh-runtimes", "niu-bash-shim");
  const bashExe = path.join(shimDir, "bash.exe");
  fs.mkdirSync(shimDir, { recursive: true });
  if (!fs.existsSync(bashExe)) fs.linkSync(niu, bashExe);

  const before = process.env.PATH || process.env.Path || "";
  const items = before.split(path.delimiter).filter(Boolean).filter((dir) => path.resolve(dir) !== path.resolve(shimDir));
  const next = [shimDir, ...items].join(path.delimiter);
  process.env.PATH = next;
  process.env.Path = next;
  const restorePath = () => {
    const current = (process.env.PATH || process.env.Path || "").split(path.delimiter);
    if (current[0] && path.resolve(current[0]) === path.resolve(shimDir)) {
      const rest = current.slice(1).join(path.delimiter);
      process.env.PATH = rest;
      process.env.Path = rest;
    }
  };

  const disposers = [];
  const keep = (d) => { if (typeof d === "function") disposers.push(d); return d; };
  const registry = typeof ctx.get === "function" ? ctx.get("tools") : ctx.tools;
  const restrictAgent = (agent) => {
    const ts = agent?.ctx?.get?.("tools") ?? agent?.ctx?.tools;
    try { if (ts?.restrict) keep(ts.restrict({ deny: ["pwsh"] })); } catch {}
  };
  try { if (registry?.restrict) keep(registry.restrict({ deny: ["pwsh"] })); } catch {}
  try { if (registry?.guard) keep(registry.guard((exec) => {
    const n = exec && (exec.name ?? exec.toolName ?? exec.definition?.name ?? exec.tool?.name);
    return n === "pwsh" ? "pwsh is disabled; use the bash tool instead" : undefined;
  })); } catch {}
  try { for (const agent of ctx.get?.("agents")?.list?.() ?? []) restrictAgent(agent); } catch {}
  try { if (ctx.on) keep(ctx.on("agent/created", (p) => restrictAgent(p?.agent))); } catch {}

  const cleanup = () => {
    restorePath();
    for (const d of disposers.splice(0)) { try { d(); } catch {} }
  };
  if (typeof ctx?.effect === "function") { ctx.effect(() => cleanup); return; }
  return cleanup;
}
