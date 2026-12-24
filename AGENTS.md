# AGENTS.md

本仓库是 DSH 的 Host 插件封装层（JavaScript），向模型注册 `fl_bash` 工具并驱动包内 `vendor/win32-x64/flash-sh.exe`。
**Rust 解释器源码不在本仓库**：内核上游是 `LarryE135/fl-bash`，`CnsMaple/fl-bash` 是它的纯同步 fork。

## 仓库边界

- 插件代码、测试、配置和文档只提交到本插件仓库（`CnsMaple/dsh-fl-bash`）。
- `CnsMaple/fl-bash` 只用于同步上游内核：用 `gh repo sync CnsMaple/fl-bash` 或从上游同步 tag 更新它。保持该 fork 为上游镜像，不在上面承载插件代码、文档或额外业务提交。
- 同步上游插件封装层（`LarryE135/dsh-flash-presets` 的 `plugins/flash-sh/`）时，先读 [`docs/binary-sync.md`](docs/binary-sync.md) 的「上游封装层同步」。

## 按需读取的参考文档

只在命中对应分支时读取，不要一次性全部加载：

- **修改插件封装逻辑**：改工具注册、配置 schema、沙箱/审批分类器、待命池、输出截断或行补丁结构时，读 [`docs/development.md`](docs/development.md)（模块职责、配置生效链路、安全不变量、测试分层）。
- **升级二进制或同步上游**：替换 `vendor/win32-x64/flash-sh.exe`、改版本号、或从上游 `plugins/flash-sh/` 合并更新时，读 [`docs/binary-sync.md`](docs/binary-sync.md)（版本耦合点、哈希三处一致步骤、同步差异清单）。
- **查用户配置或安装方式**：查配置默认值、环境变量优先级或安装启停说明时，直接读 [`README.md`](README.md) 的「启用与停用」「配置项」。这两节是配置文档的唯一来源，在其他文档里只放指针。

## 验证闭环（verify loop）

每次修改代码或测试后按顺序执行，所有步骤的完成标准都满足才算完成：

1. **跑默认测试套件**：在仓库根目录执行 `node test/run.mjs`（或 `npm test`）。
   - 完成标准：退出码为 `0`，且输出末尾包含 `fl-bash 自测：全部通过`。
2. **按改动范围跑二进制测试**：改动涉及真实执行、`read`、进程树收尾或二进制版本时，参照 [`docs/development.md`](docs/development.md) 的「测试分层」选择对应脚本并设置 `FLASH_SH_TEST_BIN`。
   - 完成标准：被运行的每个测试进程退出码均为 `0`。`job-tree.mjs` 含多组超时杀进程树用例，全量二进制套件可能超过 5 分钟；直接运行对应单文件脚本或给外层执行器设置不少于 `600000` ms 的超时，避免中途超时遗留测试子进程。
3. **在本机已安装插件上实测**：当本仓库以 `link:` 方式安装到本机 profile 时，改完代码后触发一次行重载（在 DSH 中用 `plugin_manager` 的 `set_plugin` 对 `fl-bash-standalone` 重设 `enabled: true`，或在插件页重开该行），然后在新会话调用 `fl_bash` 执行探针命令 `echo probe $((6*7))`。
   - 完成标准：`fl_bash` 返回 `exitCode` 为 `0`，`stdout` 为 `probe 42`。

## 不可破坏的约定

- **标识符稳定**：`package.json` 的包名保持 `fl-bash`，`cordis.patch.yml` 的行 id 保持 `fl-bash-standalone`，工具名保持 `fl_bash`。用户的 profile 覆盖和防双注册协调器都按这些标识匹配。
- **默认开启与替换 `pwsh` 不回退**：`cordis.patch.yml` 保持 `config.enabled: true`，`test/unit.mjs` 对应断言保持 `"true"`。`disablePwsh` 默认 `true`：仅在 `fl_bash` 生效期间通过 `restrict`（目录/解析）与 `guard`（执行兜底）屏蔽原生 `pwsh`，`fl_bash` 不可用或插件释放时必须放行并回收 `pwsh`，不得留下无 shell 真空。从上游同步 `cordis.patch.yml`、locale 或测试时保留本仓库的默认开启差异（同时记住：代码内 schema 默认仍是 `false`，自定义 profile 行覆盖需重述 `enabled: true`）。
- **随包二进制完整性闭环**：替换默认路径下的 `vendor/win32-x64/flash-sh.exe` 时，同步更新 `flash-sh.exe.sha256` 与 `scripts/check-flash-sh.ps1` 里的 `$ExpectedSha256`。插件启动时哈希缺失或不匹配会拒绝注册 `fl_bash`。
- **许可证随包保留**：提交中始终包含 `LICENSE`（保留 LarryE135 版权声明）、`NOTICE`、`THIRD_PARTY_LICENSES.md` 和 `THIRD_PARTY_LICENSE_TEXTS.txt`。
- **隐私与去敏**：代码注释、文档、示例路径、脚本默认值和提交元数据一律使用通用占位（`<plugin-dir>`、`$HOME`、`%TEMP%`），Git 提交作者使用 GitHub 用户名与 GitHub noreply 邮箱。
  - 提交前完成标准：全仓库跟踪文件搜索本机用户名命中数为 `0`，且 `git log -1 --format="%an <%ae>"` 不含本机用户名。

## 提交前自查

1. `node test/run.mjs` 退出码为 `0`。
2. 没有新增指向开发者本机绝对路径的硬编码（测试用的临时目录由 `os.tmpdir()` 或 `fs.mkdtempSync` 生成）。
3. `git status --short` 里没有 `.tgz`、临时日志或 `node_modules` 残留。
