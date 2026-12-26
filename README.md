# fl-bash（独立 DSH 插件）

给 DeepSeek Harness（DSH）Windows x64 添加 **`niu-bash`** Bash 兼容 shell 工具的独立插件包。内置单文件 Rust 解释器 `flash-sh.exe`，常用 coreutils、`grep`、`sed`、`awk`、`diff`、`find`、`xargs` 和内置 `jq` 都编在 exe 里，**不依赖 Git Bash / WSL / MSYS2**。

- **替代 `pwsh` 使用**：工具名为 `niu-bash`，不占用 `bash` 名字；默认开启 `disablePwsh`——仅在本插件的 `niu-bash` 完成注册激活期间屏蔽所有预设下的原生 `pwsh`（对模型隐藏目录并拦截执行，含 `run_code` 内嵌调用）。停用插件、`niu-bash` 让位或设置 `disablePwsh: false` 会自动恢复 `pwsh`。
- **默认开启**：本仓库随包补丁 `cordis.patch.yml` 默认 `enabled: true`，装好后直接在 DSH 插件页开关 `niu-bash` 这一行即可启停。
- **无运行时依赖、无安装脚本**：随包二进制带 SHA256 校验，不匹配会拒绝注册工具（fail-closed）。

## 仓库与上游的关系

| 项目 | 地址 | 作用 |
| --- | --- | --- |
| 本插件仓库 | `https://github.com/CnsMaple/dsh-fl-bash` | DSH 插件封装层（JS 工具注册、沙箱/审批、待命池、大输出落盘）和随包二进制 |
| 内核源码（上游） | `https://github.com/LarryE135/fl-bash` | `flash-sh.exe` 的 Rust 源码 |
| 内核同步 fork | `https://github.com/CnsMaple/fl-bash` | 仅与上游同步的纯净 fork，不存放插件代码或插件文档 |
| 上游插件封装层 | `https://github.com/LarryE135/dsh-flash-presets`（`plugins/flash-sh/`） | 本插件封装代码的来源，本包不依赖也不挂载其中的 presets |

查看当前随包二进制的真实版本：

```powershell
./vendor/win32-x64/flash-sh.exe --version
```

当前随包二进制对应上游内核 tag `v1.1.2`。升级二进制的方法见 [`docs/binary-sync.md`](docs/binary-sync.md)。

## 安装

环境要求：Windows x64，DSH `>=0.2.1-rc.5`。

### 本地目录安装（推荐）

1. 把本仓库克隆到一个固定目录（示例中写作 `<plugin-dir>`）：

   ```powershell
   git clone https://github.com/CnsMaple/dsh-fl-bash.git <plugin-dir>
   ```

2. 在 DSH 桌面端打开 **插件 → 添加插件**，填 `<plugin-dir>` 的绝对路径；或在 DSH 会话中让 Agent 调用 `plugin_manager`：

   ```json
   { "action": "install_bundle", "target": "<plugin-dir 的绝对路径>" }
   ```

3. 如果安装结果里的 `application` 不是 `applied`（桌面 profile 偶尔需要重启才应用补丁层），完全退出桌面端（含托盘）再启动一次。

本地目录安装使用 `link:` 链接：之后修改 `<plugin-dir>` 里的代码文件，在插件页重开 `niu-bash` 行（或触发 profile 重组合）即可加载改动。

## 启用与停用

- **插件页开关（日常推荐）**：在插件列表找到标题为 `fl-bash`、行 id 为 `niu-bash` 的组件。开关切换的是 Loader 行的 `disabled`，配合本包补丁里的 `enabled: true` 可直接控制启停。
- **环境变量强制覆盖**：优先级为 `DSH_FL_BASH` 环境变量（`1` 开、`0` 关，兼容旧名 `DSH_FLASH_SH`）> 行 `config.enabled`。不要把 `DSH_FL_BASH` 写进 `.env`（DSH 启动器会拒绝含 `DSH_*` 的 `.env`）；用用户环境变量时需完全退出并重启桌面端。
- **在 profile `cordis.patch.yml` 覆盖配置时注意**：DSH 补丁对行 `config` 是**整体替换**语义，而代码里 `Config` schema 的 `enabled` 字段默认值是 `false`。自己写行覆盖时必须重述开关：

  ```yaml
  - id: niu-bash
    config:
      enabled: true
      timeoutMs: 120000
  ```

- **与 `dsh-flash-presets` 同时安装**：两边都内置了进程内协调器，任何时候只会注册一个 `niu-bash`。同时启用时 `dsh-flash-presets` 的 `fl-bash` 行优先，本包行让位并写一条日志；presets 行关闭或卸载后，本行自动接管。

## 配置项

下表中的 `enabled` 指行 `config.enabled`（本仓库 `cordis.patch.yml` 已传入 `true`）：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `enabled` | 补丁层 `true`（schema 层 `false`） | 总开关；环境变量 `DSH_FL_BASH` 优先级更高 |
| `binPath` | 包内 `vendor/win32-x64/flash-sh.exe` | 自定义 shell 可执行文件路径（配合 `engine` 可指向 `niu.exe`）；也可用环境变量 `DSH_FL_BASH_BIN`（旧名 `DSH_FLASH_SH_BIN`） |
| `engine` | `flash-sh` | 底层 shell 引擎：`flash-sh`（随包解释器）或 `niu`（外部 Niubash，配合 `binPath` 使用，走 `--norc --ec` 并关闭待命池）；也可用环境变量 `DSH_FL_BASH_ENGINE`；未显式指定时若 `binPath` 文件名为 `niu.exe` 会自动识别为 `niu` |
| `timeoutMs` | `120000` | 单次调用默认超时（毫秒）；到点整棵进程树被杀，退出码 124 |
| `maxTimeoutMs` | `600000` | 模型单次请求可允许的最大超时（毫秒） |
| `maxOutputBytes` | `30000` | stdout / stderr 各自回传给模型的字节上限：保留开头和结尾，完整输出写入 `%TEMP%` 下的 `fl-bash-spill-*` 并回传路径 |
| `approval` | `"sandboxed"` | `sandboxed`（会话非完全访问时请求审批）/ `read-only`（仅只读会话）/ `off`（从不请求，风险见下文） |
| `approvalMemory` | `"session"` | `session`（退回审批路线下按命令名与管道/重定向/后台特征记忆，纯只读命令免问；危险命令与敏感写每次问）/ `off`（退回路线每次都问） |
| `sandbox` | `"auto"` | `auto`（有 `ctx.sandbox` 时在 DSH 沙箱内运行；不可用时退回命令分类审批）/ `off`（不进沙箱，只走分类审批）；环境变量 `DSH_FL_BASH_SANDBOX=0/1` 可覆盖 |
| `allowNonWindows` | `false` | 仅供开发测试：允许非 Windows x64 平台注册（必须同时指定自定义 `binPath`） |
| `disablePwsh` | `true` | 在 `niu-bash` 注册生效期间屏蔽原生 `pwsh`：对所有存量与新建 Agent 调用官方 `tools.restrict({ deny: ["pwsh"] })` 隐藏目录并阻断解析，外加 `tools.guard` 执行兜底（仅当注册表中存在 `niu-bash` 时拦截 `pwsh`，防止无 shell 真空）。设为 `false` 或停用插件可恢复 `pwsh` |

## 安全模型摘要

- **沙箱路线（默认）**：会话配置了 DSH 沙箱时，命令通过 `ctx.sandbox.confine` 以会话沙箱策略包裹执行；沙箱 runner 故障、超时参数不合规或升级审批被拒时按 fail-closed 处理，不会静默裸跑。
- **退回审批路线**：拿不到沙箱或会话策略时，按内置命令分类器请求审批。分类器失败即关闭：审批被拒、取消、无审批渠道或审批接口报错都不执行。
- **敏感写入与高危操作每次确认**：写 `.git/`、`package.json`、`.env*`、脚本文件、`node_modules/` 等会被自动执行的路径，以及 `git push --force`、`npm publish`、解释器 `-c/-e` 内联代码、下载管道执行等写法不会进入会话记忆，每次单独确认。
- **环境变量脱敏**：名称含 `KEY`/`TOKEN`/`SECRET`/`PASSWORD`/`PAT`/`AUTH` 等特征的变量不会传给子 shell；`DSH_*` 仅注入从宿主 `shellEnv.collect` 收集并过滤后的受管变量。
- **`approval: "off"` 的风险**：在沙箱不可用的退回模式下，所有命令都会以当前用户权限直接执行、不做任何确认。只建议在一次性虚拟机或容器中使用。

## 与 bash 的已知差异（速览）

完整差异表随内核版本演进，查看上游对应 tag 的 README（`https://github.com/LarryE135/fl-bash` 的对应 release tag）最准确。常用注意点：

- Windows 外部程序（`git`、`node`、`python`、`npm` 等）照常通过 PATH 调用；`sh -c` / `bash -c` 默认由 `flash-sh` 自身执行，不会转发给 PATH 里的 Git Bash 或 WSL `bash.exe`。
- Windows 下没有 Unix 权限/进程模型的内置 `chmod`、`id`、`ps`、`stat`；`ls -l` 权限列恒显示为占位值，`ulimit` 恒报 `unlimited`。
- 路径支持 `/c/x` 与 `C:\x` 混写、`~` 展开、`/tmp` 映射到临时目录、`/dev/null`、`/dev/zero`、`/dev/urandom`（只读）。
- 脚本文件请用 LF 换行；CRLF 行尾的 `\r` 会像 Linux bash 一样保留在单词里。
- 内置 `jq` 是常用子集；如果 PATH 里装了完整版 `jq`，默认优先使用 PATH 里的版本（设 `FLASH_SH_JQ=builtin` 可强制用内置版）。

## 验证安装是否工作

1. 运行随包只读自检脚本（检查 exe 存在性、SHA256 与可执行性）：

   ```powershell
   pwsh -File ./scripts/check-flash-sh.ps1
   ```

2. 在 DSH 新会话里对模型说：“用 `niu-bash` 执行 `echo $((6*7)); uname -s` 并把原始输出贴出来”。正常时能看到 `42` 和系统名输出。

## 开发文档

- Agent 或贡献者改代码前请先读 [`AGENTS.md`](AGENTS.md)。
- 修改插件封装逻辑、审批分类器或待命池：见 [`docs/development.md`](docs/development.md)。
- 升级或替换随包 `flash-sh.exe`：见 [`docs/binary-sync.md`](docs/binary-sync.md)。

## 许可与致谢

- 插件封装层与解释器均基于 MIT License 开源，上游作者为 [LarryE135](https://github.com/LarryE135)（见 [`LICENSE`](LICENSE) 与 [`NOTICE`](NOTICE)）。
- `flash-sh.exe` 静态链接的第三方 Rust crate 许可清单与全文见 `THIRD_PARTY_LICENSES.md` 和 `THIRD_PARTY_LICENSE_TEXTS.txt`。
- `icon.svg` 为本仓库绘制的终端图标；`lib/` 代码来自上游 `plugins/flash-sh/`，本仓库在此基础上修改了默认开启配置、补充了图标与独立维护文档。
