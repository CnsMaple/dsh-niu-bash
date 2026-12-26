# 开发与测试参考

本文只记录跨分支不易从代码直接看出的结构与不变量。具体字段默认值请直接看 `lib/index.js` 的 `DEFAULTS` / `buildSchemasteryConfig`。

## 模块职责

| 文件 | 职责 |
| --- | --- |
| `lib/index.js` | 插件入口（`name = "niu-bash"`、`Config` schema、`apply`）：命令分类器、审批门 `gate`、沙箱/退回双路线、`installPwshDenial`、协调器入场与释放 |
| `lib/niu-bash/skill.js` | 运行时执行 `niu skill install --target <目录>`，解析生成的 `SKILL.md` 并以 `resourceBase` 注册到 `ctx.skills`；返回注销并删目录的释放函数 |
| `lib/niu-bash/standby.js` | `runFlashSh` 执行器：niu 模式走 `buildDirectArgv`（`--norc --ec` + guard 超时杀树 + `Capture` 落盘溢出）；flash-sh 模式保留 `StandbyPool` / `SandboxedStandbyPool` |
| `lib/niu-bash/coordinator.js` | 进程级协调器：同工具注册表内对 `TOOL_NAME`（`niu-bash`）做优先级选举，避免多个来源同时重复注册 |
| `lib/niu-bash/env.js` | `envOf` 环境变量优先级（`DSH_NIU_BASH_*` → `DSH_FL_BASH_*` → `DSH_FLASH_SH*`）、子进程脱敏 `childEnv`、SHA-256、整树 `taskkill` |
| `lib/niu-bash/spill.js` | 有界输出捕获与磁盘溢出（前缀 `niu-bash-spill-`） |
| `lib/niu-bash/approval-ui.js` | 审批卡 `displayReason`（中英文）与不可见字符防伪展示 |
| `lib/niu-bash/runtime-bin.js` | 仅旧 `flash-sh` 随包路径使用的 staged runtime 复制与释放 |

## 启动与技能生命周期

1. `apply` 经 `resolveConfig` 合并配置与 `DSH_NIU_BASH_*` 环境变量；`engine === "niu"` 且未给 `binPath` 时由 `findNiuBin` 从 `PATH` 查找 `niu.exe`。
2. `decide` 确认目标二进制存在后，`createPlugin` 进入协调器 `claims` 参与选举；胜出 `claim.activate()` 时执行 `registry.register(definition)`。
3. 工具注册成功后安装 `installPwshDenial`（若 `disablePwsh`），并在 `engine === "niu"` 时调用 `registerNiuSkill` 生成注册技能。
4. `deactivate`（协调器让位）或 `release`（插件停用/卸载）都会注销 `niu-bash` 工具、释放 `pwsh` 限制、注销动态技能并删除 `dsh-niu-bash-skill-<pid>` 生成目录。niu 模式下待命池为 `null`，清理路径一律使用可选链保护。

## 安全不变量（改代码必须守住）

- **审批 fail-closed**：`approval` 非 `off` 时，会话权限模式读不到、审批服务缺失、审批调用抛错或结果非放行，一律拒绝执行；等待审批期间沙箱策略或工作区根改变同样拒绝。
- **不制造无 shell 真空**：`tools.guard` 只在注册表中能查到 `TOOL_NAME` 时拦截 `pwsh`；释放 `niu-bash` 前或同时必须解除 `pwsh` 限制。
- **工具单活跃注册**：进程内同一工具注册表只应有一个活跃的 `niu-bash` 注册；卸载或让位时 `registry.register` 返回的 disposer 必须调用。
- **整树杀进程**：硬杀超时进程必须用 `taskkill.exe /T /F` 绝对路径，不能依赖 PATH 查找。
- **分类器改动补测试**：改分类规则同步补 `test/adversarial.mjs` 或 `test/sandbox.mjs` 用例，不要放宽既有安全断言去掩盖失败。

## 测试分层

`node test/run.mjs`（`npm test`）默认运行：`unit.mjs`、`adversarial.mjs`、`sandbox.mjs`、`sandbox-standby.mjs`，Windows 下加跑 `niu-engine.mjs`（真实 `niu.exe` 引号/退出码/超时/取消）和 `skill-gen.mjs`（零静态 `SKILL.md` + 动态生成注册），最后跑 `host.mjs`（无 `FLASH_SH_TEST_BIN` 或宿主依赖时自动跳过）。

| 测试文件 | 单独运行方式与用途 |
| --- | --- |
| `unit.mjs` | `node test/unit.mjs`；Config、补丁行、分类器、超时与协调器（旧 flash-sh 协议断言在配置里显式写 `engine: "flash-sh"`） |
| `niu-engine.mjs` | `node test/niu-engine.mjs`；需 PATH 中有 `niu.exe` 或设 `NIU_TEST_BIN` |
| `skill-gen.mjs` | `node test/skill-gen.mjs`；验证仓库零 `SKILL.md` 且动态生成/注册/释放闭环正常 |
| `version.mjs` | `node test/version.mjs`；核对随包 `flash-sh.exe` 的 SHA-256 三处一致及内核自身版本（与插件包版本独立） |
| `job-tree.mjs` / `standby-output.mjs` | 仅回退 flash-sh 模式：设 `FLASH_SH_TEST_BIN` 后由 `test/run.mjs` 触发；全量跑超时较长，外层超时建议 ≥ `600000` ms |

已知环境现象：部分机器 PATH 上的 `node` 是 pnpm/scoop 二次启动垫片，`unit.mjs` 里以 `process.execPath` 作假二进制做 250ms 版本探测可能偶发卡在 `probing`；仅该项超时失败时直接重跑一次确认，不要改宽安全断言。
