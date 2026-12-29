# dsh-niu-bash

让 **DSH 官方 `bash` 工具**在 Windows 上使用 **Niubash** 执行命令，同时屏蔽 `pwsh`。

本包不实现自己的 shell 工具、后台任务或沙箱。`run_in_background`、超时自动晋升、`job_output` / `job_list` / `job_kill`、沙箱审批、输出渲染与 UI 卡片全部来自官方 `dsh-tool-bash` / `dsh-bash-sandbox`，官方升级后会自动继承。

## 工作原理

1. `cordis.patch.yml` 启用 `bash-sandbox` 和 `tool-bash`，禁用 `pwsh-sandbox` 和 `tool-pwsh`。
2. 插件在 `$DSH_HOME/dsh-runtimes/niu-bash-shim/` 创建指向 `niu.exe` 的硬链接 `bash.exe`。
3. 插件把该目录前置到 DSH 进程的 `PATH`，使官方执行器调用的 `bash -c` 命中 Niubash。
4. 插件通过 `tools.restrict` 和 `tools.guard` 隐藏并拦截 agent preset 作用域中的 `pwsh`。
5. 插件卸载时恢复 `PATH`（若首项仍是 shim 目录）并撤销工具限制；磁盘上的 shim 文件保留。

## 安装与要求

- Windows x64，已安装 Niubash（`niu.exe` 在 `PATH` 中），DSH >= `0.4.0-rc.1`。
- 在 DSH 的插件页添加本仓库或本地目录，并启用 `dsh-niu-bash` 行。
- 可选配置：`config.binPath` 指定 `niu.exe` 的绝对路径；未设置时读取 `DSH_NIU_BASH_BIN` 或 `PATH` 中的 `niu.exe`。

验证命令：

```bash
command -v bash
```

预期指向 `.dsh/dsh-runtimes/niu-bash-shim/bash`。

## 开发与测试

```bash
npm test
```

入口只有 `lib/index.js`。不要重新引入自有的 shell 工具注册或后台任务实现。
