# AGENTS.md

本仓库是 DSH 的 Windows Host 插件 `niu-bash`：默认调用外部 Niubash（`niu.exe`）执行 shell 命令，并在运行时生成注册官方 `niubash` 技能。修改代码前先读本文，再按下方指针只加载对应参考。

## 按需指针（命中分支才读）

- 改配置、安装方式或启用/停用逻辑：读 [`README.md`](README.md) 的「配置项」「安装」。配置默认值查 `lib/index.js` 的 `DEFAULTS` 与 `buildSchemasteryConfig`，不要从旧文档抄值。
- 改工具注册、`disablePwsh`、命令分类器或沙箱/审批逻辑：读 [`docs/development.md`](docs/development.md)（模块职责与安全不变量）。
- 仅当替换或重编随包回退二进制 `vendor/win32-x64/flash-sh.exe`：读 [`docs/binary-sync.md`](docs/binary-sync.md)（哈希与版本同步）。

## 不可破坏的约定

- **标识一致**：`package.json` `name` 为 `niu-bash`，`cordis.patch.yml` 行 `id` 与 `name` 均为 `niu-bash`，`lib/niu-bash/coordinator.js` 的 `TOOL_NAME` 为 `niu-bash`。
- **默认开启与 pwsh 可回收**：随包补丁保持 `config.enabled: true`；profile 覆盖 `config` 时必须重述 `enabled: true`（整体替换语义）。`disablePwsh` 默认 `true`，只在 `niu-bash` 已注册时拦截 `pwsh`，释放时必须完整归还 `pwsh`。
- **技能正文唯一来源是 `niu` 命令**：仓库内保持零 `SKILL.md`。运行时只能通过 `niu skill install --target <临时目录>` 读取生成结果并调用 `ctx.skills.register`（`lib/niu-bash/skill.js`）注册，释放时注销并删除临时目录。
- **随包回退二进制哈希闭环**：`vendor/win32-x64/flash-sh.exe` 变更时，同步更新同名 `.sha256` 与 `scripts/check-flash-sh.ps1` 中的 `$ExpectedSha256`（运行时缺失或不匹配会拒绝注册 `engine: flash-sh`）。默认 `engine: niu` 走外部路径，不受此校验阻塞。
- **许可与归属**：保留 `LICENSE`、`NOTICE`、`THIRD_PARTY_LICENSES.md`、`THIRD_PARTY_LICENSE_TEXTS.txt` 中的原始 LarryE135 版权与依赖许可。
- **隐私与提交身份**：跟踪文件只写通用占位（`$HOME`、`%TEMP%`、`<plugin-dir>`），提交作者用 GitHub 用户名与 GitHub noreply 邮箱。

## 验证闭环（按顺序完成）

1. **默认测试套件**：仓库根目录运行 `node test/run.mjs`。
   - 完成标准：退出码为 `0`，输出包含 `dsh-niu-bash 自测：全部通过`。其中 `skill-gen.mjs` 会自动验证仓库零静态 `SKILL.md` 与动态技能注册/释放。
2. **回退二进制测试（仅改动涉及 flash-sh 执行/版本/进程树时）**：按 [`docs/development.md`](docs/development.md) 设置 `FLASH_SH_TEST_BIN` 运行对应测试。
   - 完成标准：所选测试进程退出码均为 `0`（整树超时类用例外层超时设不小于 `600000` ms）。
3. **本机 link 实测（当本仓库挂载到本机 profile）**：确认 `list_plugins` 中精确 `entryId`（当前为 `include:niu-bash`）后用 `plugin_manager` `set_plugin` 设 `enabled: true` 触发重载，然后在会话中调用 `niu-bash` 执行 `echo probe $((6*7))`。
   - 完成标准：`exitCode` 为 `0`，`stdout` 含 `probe 42`。
4. **提交前自查**：全仓库跟踪文件搜索开发者本机用户名（可用 `git grep`）命中数为 `0`；`git status --short` 无 `.local/`、`.tgz`、临时日志或测试残留；`git log -1 --format="%an <%ae>"` 使用 noreply 邮箱。
