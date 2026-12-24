# 插件封装层开发与测试参考

本文供修改 `lib/`、配置 schema、安全分类器或测试时按需查阅。安装和配置说明见 [`../README.md`](../README.md)。

## 启动与执行链路

1. Loader 加载 `cordis.patch.yml` 插入的行：`id: fl-bash-standalone`，`name` 为 `fl-bash`，`config.enabled` 为 `true`。包入口为 `lib/index.js`（默认导出 `createPlugin({ owner: "fl-bash" })` 返回的 `{ name, inject: ["tools"], Config, apply }`）。
2. `applyPlugin(ctx, config)` 先执行 `resolveConfig` 和 `decide`：`decide` 按环境变量、平台（默认仅 Windows x64）与 `cfg.enabled` 决定是否注册。
3. 使用随包二进制时，启动前读取 `flash-sh.exe.sha256`（必须是 64 位十六进制且与实际 SHA256 完全一致），通过后调用 `stageRuntimeBinary` 把 exe 暂存到运行时目录（规避下载目录低完整性标签和杀软路径拦截），并在插件释放时调用 `runtime.release()`。
4. 创建 `StandbyPool`（退回模式待命池）与 `SandboxedStandbyPool`（沙箱模式受限待命池），用 `toolDefinition` 构造 `fl_bash` 工具定义。
5. 通过 `coordinator.js` 参与进程内选举，确认无更高优先级持有者后调用 `registry.register(definition)` 注册进 `ctx.get("tools")`。所有清理逻辑挂在 `ctx.effect`（或 `dispose` 事件）上。

## 模块职责

| 文件 | 职责 |
| --- | --- |
| `lib/index.js` | `Config` schema（优先加载可选 peer `@deepseek-ai/schemastery`，失败退回自带 `FallbackConfig` Standard Schema）、`DEFAULTS`、工具参数与描述、单次调用主流程（沙箱/回退路线选择、审批闸、workdir 解析）、`createPlugin` 与导出项 |
| `lib/fl-bash/coordinator.js` | 防双注册协调：进程内 `Symbol.for("dsh-flash-sh/presets-intent@1")` 意图状态、按 `tools` registry 分层的 owner 选举（presets 行优先级高于独立行）、第三方先注册时的等待与补位 |
| `lib/fl-bash/standby.js` | `--standby` 预热池：`FSHR` 就绪握手与 `FSH1` 帧协议、按 `--version` 探测 `flash-sh` 版本自动停用不兼容池、沙箱受限待命按完整 confinement argv + enforcement 分桶、LRU 槽位与超时回收 |
| `lib/fl-bash/env.js` | 环境变量过滤（敏感词、前缀、`FLASH_SH_*` 控制变量白名单）、`shellEnv.collect` 受管 `DSH_*` 合并、SHA256 计算、`taskkill` 绝对路径构造、confinement 合法性校验 |
| `lib/fl-bash/approval-ui.js` | 审批卡片文本排版（中英文前几行摘要、可见宽度截断、升级说明与记忆范围提示） |
| `lib/fl-bash/spill.js` | 输出头尾按 UTF-8 边界截断、超大输出流式写入系统临时目录下 `mkdtemp` 随机目录（目录 0700、文件 0600 `O_EXCL`）、单进程 64 MB 累计上限、会话结束清理与 24h 陈旧目录清理 |
| `lib/fl-bash/runtime-bin.js` | 随包 exe 的暂存与释放（`stageRuntimeBinary`） |

## 配置生效顺序（容易踩坑）

- `lib/index.js` 里的 `DEFAULTS.enabled` 是 `false`（schema 的字段默认值也来自它）；**本仓库默认开启是由 `cordis.patch.yml` 显式传入 `config.enabled: true` 实现的**。所以测试或代码直接调 `apply` 且传 `{}` 时，插件按 `enabled: false` 不注册——这是预期行为。
- 优先级：环境变量 `DSH_FL_BASH`（值 `1` 或 `0`，旧名 `DSH_FLASH_SH`）高于 `config.enabled`。沙箱开关同理：`DSH_FL_BASH_SANDBOX` 高于 `config.sandbox`。
- `cordis.patch.yml` 的行 `config` 被 profile 补丁覆盖时整体替换（不深度合并），因此文档已提醒覆盖者重述 `enabled: true`（若要保留 `disablePwsh: false` 也一并重述）。

### `disablePwsh` 屏蔽原生 `pwsh` 的实现（`lib/index.js` 的 `installPwshDenial`）

- 只在 `fl_bash` 自身启用且 `registry` 有效时安装；卸载/停用 `fl-bash-standalone` 行时通过 `ctx.effect` 调 `release` 回收全部 `restrict` 限制、`guard` 守卫和 `agent/created` 监听。
- 目录与解析隐藏：对每个存量 Agent（`ctx.get("agents").list()`）和每个新建 Agent（`agent/created` 事件）在其 `agent.ctx` 上调用 `tools.restrict({ deny: ["pwsh"] })`（WeakSet 去重）。预设注册的 `pwsh` 相对 Agent 作用域属于继承工具，`restrict` 同时在 `visible()` 与 `getRegistration()` 生效，因此模型工具列表与 PTC `run_code` 内嵌调用都看不到 `pwsh`。
- 执行兜底：全局 `registry.guard` 兼容从 `exec.name ?? exec.toolName ?? exec.definition?.name` 取工具名；仅当 `lookup(registry, "fl_bash")` 存在时才拒绝 `pwsh`，保证 `fl_bash` 失效时原生 `pwsh` 自动放行。

## 安全不变量（改代码时必须守住）

1. **Fail-closed 审批**：`approval` 不为 `off` 时，读不到会话权限模式、无审批服务、审批调用抛错、结果不是放行一律不执行。等待审批期间若会话沙箱策略或工作区根发生变化，同样拒绝执行。
2. **沙箱优先且不静默降级**：沙箱模式下命令以 `confine([exe, "--timeout", 秒, "-c", command], 会话策略)` 包裹；升级沙箱权限只对本次调用生效，绝不写进待命池缓存。runner 返回 `SANDBOX_UNAVAILABLE` 或策略异常时按 `lib/index.js` 中既有路线处理，不把失败误当成命令未执行而盲目重跑。
3. **分类器保守启发式**：只读免审批名单不含 `jq`、`tee`、`xargs`、外部解释器等，并检查写重定向、后台 `&`、`$(...)`、heredoc、前置环境赋值、跟随符号链接参数以及 glob 命中的真实路径。git 只给明确只读子命令共用记忆，其余按子命令记忆；写 `.git/`、`package.json`、`.env*`、脚本扩展名等敏感目标，以及强推/发布类操作每次都问。改分类规则时同步补 `test/adversarial.mjs` 或 `test/sandbox.mjs` 用例。
4. **不双注册、不泄漏进程**：任何时候进程内只应有一个活跃的 `fl_bash` 注册；插件卸载或 claim 让位时必须释放 dispose 函数、两个待命池与 staged runtime。子进程超时或硬杀必须使用绝对路径 `taskkill.exe /T /F`（Windows），不能依赖 PATH 查找。

## 测试分层

测试入口是 `test/run.mjs`。`node test/run.mjs`（或 `npm test`）不设置环境变量时依次运行 `unit.mjs`、`adversarial.mjs`、`sandbox.mjs`、`sandbox-standby.mjs`、`host.mjs`；其中依赖真实二进制的分支和缺依赖的宿主分支会自动跳过。

| 测试文件 | 覆盖内容 | 单独运行方式（在仓库根目录） |
| --- | --- | --- |
| `test/unit.mjs` | Config 校验、默认值、补丁行结构、分类器、spill、超时辅助函数 | `node test/unit.mjs`（无需二进制） |
| `test/adversarial.mjs` | 命令分类绕过对抗用例与良性误伤用例 | `node test/adversarial.mjs` |
| `test/sandbox.mjs` | 沙箱路线（Route A）与退回审批路线（Route B）双路线回归 | `node test/sandbox.mjs` |
| `test/sandbox-standby.mjs` | 沙箱待命池分桶、预热、LRU、取消与故障回退 | `node test/sandbox-standby.mjs` |
| `test/host.mjs` | 用真实 `cordis` 和 `dsh-tools` 测注册、执行、超时、截断、取消、审批与撞名 | 先设 `$env:FLASH_SH_TEST_BIN` 指向包内 exe 绝对路径，再执行 `node test/host.mjs`（找不到宿主包会自动跳过） |
| `test/read-regress.mjs` | 管道/文件/子 shell 场景下的 `read` 逐行不越位回归（150 条） | `node test/read-regress.mjs <flash-sh.exe 绝对路径>` |
| `test/version.mjs` | 二进制 `--version`、`package.json`、`.sha256`、`check-flash-sh.ps1` 四处一致性 | `node test/version.mjs <flash-sh.exe 绝对路径>` |
| `test/job-tree.mjs` / `test/standby-output.mjs` | `--timeout` 与父进程被杀时的整树回收、待命模式输出完整性 | 设置 `FLASH_SH_TEST_BIN` 后运行 `node test/run.mjs` 触发；全量含这两组会跑数分钟，外层超时至少给 10 分钟 |

已知环境现象：某些开发机的 `node` 在 PATH 上是 pnpm/scoop 的二次启动垫片，`unit.mjs` 里拿 `process.execPath` 当非 flash-sh 假二进制做 250ms 版本探测时可能偶发卡在 `probing`。如果只有这一项失败，直接重跑 `node test/unit.mjs` 确认是启动延迟；不要用放宽安全断言来压掉它。
