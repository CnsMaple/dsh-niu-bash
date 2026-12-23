# 二进制升级与上游封装层同步

本文供替换随包 `vendor/win32-x64/flash-sh.exe`、升级版本或同步上游 `plugins/flash-sh/` 时按步骤执行。
内核源码仓库（上游 `LarryE135/fl-bash` 及纯同步 fork `CnsMaple/fl-bash`）只存放内核 Rust 工程；升级操作只改动本插件仓库。

## 版本与哈希的耦合关系（先看）

先运行 `./vendor/win32-x64/flash-sh.exe --version` 查看当前真实版本（文档不维护版本号副本）。`test/version.mjs` 强制以下四处一致，因此**本插件的 `package.json` 版本号跟随所打包的 `flash-sh` 版本号**：

1. `vendor/win32-x64/flash-sh.exe` 运行 `--version` 输出的 `flash-sh X.Y.Z` 与 `package.json` 的 `"version": "X.Y.Z"` 相同。
2. `vendor/win32-x64/flash-sh.exe` 的实际 SHA256 与 `vendor/win32-x64/flash-sh.exe.sha256` 的首个字段相同。
3. `scripts/check-flash-sh.ps1` 里的 `$ExpectedSha256` 单引号赋值值（64 位小写 hex）与实际 SHA256 相同。
4. `scripts/check-flash-sh.ps1` 提示文本里形如 `fl-bash X.Y.Z 发布的 exe`（或 `与 X.Y.Z 发布的 exe`）的版本号全部等于 `package.json` 的 `version`。

插件启动时的硬校验只检查第 2 项（`.sha256` 缺失、格式错误或哈希不匹配都会拒绝注册 `fl_bash`）；第 1、3、4 项由 `test/version.mjs` 保证发版一致性。

## 路径 A：使用上游预编译二进制升级（推荐）

上游内核 GitHub Releases 和上游 `LarryE135/dsh-flash-presets` 仓库都会发布编译好的 `flash-sh.exe`，与官方包内二进制一致。

1. **下载并核验官方来源**：在系统临时目录下载目标 tag（`vX.Y.Z`）的 `flash-sh.exe` 和官方 `flash-sh.exe.sha256`（或 Release 里的 `SHA256SUMS.txt`）。完成标准：本地计算的 SHA256 与官方发布值逐字符相等。
2. **替换并更新四处元数据**：
   - 覆盖 `vendor/win32-x64/flash-sh.exe`，更新 `vendor/win32-x64/flash-sh.exe.sha256`（格式：64 位小写哈希、两个空格、文件名 `flash-sh.exe`）。
   - 更新 `scripts/check-flash-sh.ps1` 的 `$ExpectedSha256` 和对应版本号提示文本。
   - 把 `package.json` 的 `version` 改为同一个 `X.Y.Z`。
   - 如果上游该版本的第三方 Rust 依赖或许可文件有变动，从上游同一 tag 同步 `NOTICE`、`THIRD_PARTY_LICENSES.md`、`THIRD_PARTY_LICENSE_TEXTS.txt`。
   - 完成标准：`git diff --stat` 只包含预期文件，没有混入临时下载文件。
3. **跑一致性检查与默认测试**：执行 `node test/version.mjs`（默认读取 `vendor` 里的 exe）和 `node test/run.mjs`。完成标准：两条命令退出码均为 `0`。
4. **实机冒烟**：若本仓库已 link 安装到本机 profile，重载 `fl-bash-standalone` 行后在新会话调用 `fl_bash` 执行 `echo ok $((6*7))`。完成标准：返回 `exitCode` 为 `0`、`stdout` 含 `ok 42`。

## 路径 B：从内核源码自行编译升级

1. **同步 fork（如需）**：执行 `gh repo sync CnsMaple/fl-bash` 将 fork 与上游 `LarryE135/fl-bash` 对齐（或直接从上游仓库克隆）。保持内核 fork 纯净，只接收上游同步。
2. **在系统临时目录构建**：在系统临时目录下临时克隆 `CnsMaple/fl-bash`（或上游仓库）并 `git checkout vX.Y.Z`，不在本插件目录内嵌套内核仓库。
   - Stable 标准构建：`cargo build --release --locked`，产物在 `target/release/flash-sh.exe`。
   - Windows GNU 目标构建：`cargo build --release --locked --target x86_64-pc-windows-gnu`，产物在 `target/x86_64-pc-windows-gnu/release/flash-sh.exe`。
   - 体积优化发行构建（Nightly）：按上游 README 安装带 `rust-src` 的 `nightly-x86_64-pc-windows-gnu` 后执行 `BUILD_STD=1 ./build-dist.sh x86_64-pc-windows-gnu`，按上游 `env.sh.example` 配置 `--remap-path-prefix` 去掉构建机绝对路径前缀。
   - 完成标准：产物执行 `--version` 输出目标版本 `flash-sh X.Y.Z ...`，且在临时内核仓库内 `cargo test --release --locked` 退出码为 `0`。
3. 回到本插件仓库，执行「路径 A」的第 2–4 步。
4. 删除临时内核克隆目录。完成标准：临时目录已不存在，插件仓库 `git status --short` 无额外未跟踪文件。

## 上游插件封装层同步

上游封装代码位于 `LarryE135/dsh-flash-presets` 的 `plugins/flash-sh/`。同步时按以下清单对照，保留本仓库的独立化差异：

| 路径 | 同步策略 |
| --- | --- |
| `lib/` | 正常同步上游 JS 实现；若上游 `lib/index.js` 的 `DEFAULTS.enabled` 仍为 `false`，保留我们的补丁层 `enabled: true` 设计即可 |
| `test/` | 同步测试用例；保留 `unit.mjs` 中默认 `enabled` 断言为 `"true"` |
| `cordis.patch.yml` | 保留行 `id: fl-bash-standalone`、包名 `fl-bash`、`config.enabled: true` |
| `locale/zh.json`、`locale/en.json` | 同步文案时保留“默认开启 / Enabled by default”表述，不写回“默认关闭 / Off by default” |
| `package.json` | 保留 `"icon": "./icon.svg"`、`exports["./icon"]`、`files` 中的 `"icon.svg"`，以及指向 `CnsMaple/dsh-fl-bash` 的 `repository`/`homepage`/`bugs` |
| `icon.svg`、`AGENTS.md`、`docs/`、`README.md` | 本仓库自有文件，不用上游同名文件覆盖；仅在上游事实变化（如新增配置字段）时核对更新 README 配置表 |

同步完成标准：
- `node test/run.mjs` 退出码为 `0`。
- `node test/version.mjs` 退出码为 `0`（若同时升级了二进制）。
- 行 id 与包名未变，`git diff` 未把默认开启改回默认关闭。
