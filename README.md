# dsh-niu-bash

> 插件包名 / 行 ID：`dsh-niu-bash`；模型调用的 shell 工具名：`niu-bash`。


DeepSeek Harness（DSH）Windows x64 的独立 shell 插件：向模型注册 **`niu-bash`** 工具，由外部 **Niubash**（[`niu.exe`](https://github.com/unixwin/niubash)，Bash 5.3 兼容的 rubash + WinuxCmd GNU 工具链，不依赖 Git Bash / WSL / MSYS）执行命令；同时在运行时通过 `niu` 命令生成并注册官方 Niubash 技能。

- **工具名 `niu-bash`**：原生工具调用直接选 `niu-bash`；PTC 中使用 `tools["niu-bash"]({ command: "..." })`。
- **动态官方技能，仓库零静态 `SKILL.md`**：插件激活时执行 `niu skill install --target <临时目录>`，读取该命令实际生成的 `SKILL.md`（官方包内技能名为 `niubash`）及 `references/`，通过 DSH 的 `ctx.skills.register` 注册；停用或卸载插件时注销并清理临时目录。
- **默认开启并屏蔽 `pwsh`**：随包 `cordis.patch.yml` 设 `enabled: true`、`disablePwsh: true`。仅在本插件工具注册生效期间隐藏并拦截原生 `pwsh`；停用、释放或 `disablePwsh: false` 时自动归还 `pwsh`。
- **默认从 PATH 找 `niu.exe`**：命令以 `niu --norc --ec <UTF-8 base64>` 下发，引号和变量不经多层转义。兼容保留 `engine: "flash-sh"`（使用随包并校验 SHA-256 的 `flash-sh.exe`）作为可选回退。

## 前置条件

- Windows x64，DSH `>=0.2.1-rc.5`。
- 默认引擎需要 `niu.exe`：把 Niubash 安装目录加入系统/用户 `PATH`，或在配置 `binPath` 中指定绝对路径。

## 安装

### 本地目录安装（link，开发推荐）

1. 克隆到固定目录（示例写作 `<plugin-dir>`）：

   ```sh
   git clone https://github.com/CnsMaple/dsh-niu-bash.git <plugin-dir>
   ```

2. 在 DSH 桌面端 **插件 → 添加插件** 填入 `<plugin-dir>` 的绝对路径；或由 Agent 调用 `plugin_manager`（`action: "install_bundle"`，`target` 为 `<plugin-dir>` 绝对路径）。

安装后插件页会出现行 **`niu-bash`**，默认启用。

### 更新本地代码后

若仓库以 `link:` 方式挂载，改动文件会触发 DSH HMR 自动重组；手动确认或恢复时可用 `plugin_manager` 的 `set_plugin` 对精确行 `entryId`（如 `include:niu-bash`）设 `enabled: true`。

## 配置项

`package.json` 的导出 schema 与 `lib/index.js` 中的 `DEFAULTS` / `buildSchemasteryConfig` 是配置字段的唯一事实来源。本插件 bundle 补丁已写入 `enabled: true` 和 `engine: niu`：

| 字段 | 默认值（bundle 行生效值） | 说明 |
| --- | --- | --- |
| `enabled` | `true`（补丁层；schema 层为 `false`） | 总开关。注意：profile `cordis.patch.yml` 的 `config` 覆盖是**整体替换**，自定义 `config` 时必须重述 `enabled: true` |
| `engine` | `"niu"` | `"niu"` 使用外部 Niubash；`"flash-sh"` 使用随包兼容二进制 `vendor/win32-x64/flash-sh.exe` |
| `binPath` | `engine: niu` 时自动从 `PATH` 解析 `niu.exe` | 自定义可执行文件绝对路径；也可设环境变量 `DSH_NIU_BASH_BIN`（兼容旧名 `DSH_FL_BASH_BIN`） |
| `sandbox` | `"auto"` | 有 DSH 沙箱（`ctx.sandbox`）时在沙箱内运行，不可用时退回命令分类审批；`"off"` 始终走分类审批 |
| `approval` | `"sandboxed"` | `"sandboxed"`（会话非完全访问时审批）/ `"read-only"` / `"off"` |
| `approvalMemory` | `"session"` | 退回审批路线下按命令名与风险特征做会话内记忆（危险命令与敏感写仍每次确认）；`"off"` 每次询问 |
| `disablePwsh` | `true` | 本工具生效期间通过 `tools.restrict` 和 `tools.guard` 屏蔽原生 `pwsh` |
| `timeoutMs` / `maxTimeoutMs` | `120000` / `600000` | 默认超时与模型可申请的最大超时（毫秒）；niu 模式由插件 guard 计时并杀进程树 |
| `maxOutputBytes` | `30000` | stdout / stderr 各自回传给模型的最大字节数（保留头尾，完整输出落盘 `%TEMP%` 下 `niu-bash-spill-*`） |
| `allowNonWindows` | `false` | 仅开发测试用：允许非 Windows x64 平台注册（需自定义 `binPath`） |

环境变量优先级：`DSH_NIU_BASH_*` > 旧名 `DSH_FL_BASH_*` > 更旧名 `DSH_FLASH_SH*`。支持 `DSH_NIU_BASH`（`1`/`0` 总开关）、`DSH_NIU_BASH_BIN`、`DSH_NIU_BASH_ENGINE`、`DSH_NIU_BASH_SANDBOX`。

## 安全模型摘要

- **沙箱与 fail-closed 审批**：沙箱 runner 故障、会话权限策略读取失败、无审批渠道或审批未放行时拒绝执行，不静默裸跑。
- **敏感写与高危命令**：写 `.git/`、`package.json`、`.env*`、可自动执行的脚本路径，以及 `git push --force`、`npm publish`、下载管道执行等不进入会话记忆，每次确认。
- **子进程环境脱敏**：`KEY` / `TOKEN` / `SECRET` / `PASSWORD` 等敏感环境变量不传给子 shell。
- **防无 shell 真空**：`pwsh` 拦截仅在 `niu-bash` 当前确实注册在工具表时生效；插件释放时通过 `ctx.effect` 清理限制与动态技能。

## Niubash 使用注意

- Niubash 是原生 Windows 上的 bash 实现，不是 MSYS/Cygwin：`/c/...`、`/tmp` 是输入路径方言，会解析到真实 Windows 位置；子进程拿到的是 Windows 原生路径。
- 外部命令（`git`、`node`、`grep`、`sed`、`cp` 等）按 PATH 调用 Windows 可执行文件（GNU 核心工具来自 Niubash 配套的 WinuxCmd）。
- 涉及 ConPTY 交互的程序（如 `ssh -t`、`script` 或依赖 POSIX job-control 的 TUI）属于上游已知的边界场景，见动态注册的 `niubash` 技能文档。

## 验证安装

在 DSH 会话里让模型用 `niu-bash` 执行：

```sh
echo probe $((6*7)); niu --version | head -n 1
```

正常返回 `exitCode: 0`、`stdout` 含 `probe 42`。技能目录中应能看到 `niubash`。

随包兼容引擎（仅 `engine: "flash-sh"` 用到）的自检脚本为 `pwsh -File ./scripts/check-flash-sh.ps1`。

## 开发与文档

- 给 Agent 的仓库规则与验证闭环：[`AGENTS.md`](AGENTS.md)
- 修改工具注册、审批/沙箱分类或执行模块：[`docs/development.md`](docs/development.md)
- 仅维护随包回退二进制 `flash-sh.exe` 时：[`docs/binary-sync.md`](docs/binary-sync.md)

## 许可与致谢

- 本插件封装代码源自 [LarryE135](https://github.com/LarryE135) 的 `fl-bash` / `dsh-flash-presets`（MIT License），在此之上改为 Niubash 驱动并新增动态技能注册；原始版权声明保留在 [`LICENSE`](LICENSE) 与 [`NOTICE`](NOTICE)。
- 可选随包回退二进制 `vendor/win32-x64/flash-sh.exe` 静态链接的 Rust crate 许可清单与全文见 `THIRD_PARTY_LICENSES.md` 和 `THIRD_PARTY_LICENSE_TEXTS.txt`。
- 默认执行引擎 [Niubash](https://github.com/unixwin/niubash) 为外部独立安装的程序，其许可证归上游所有。
