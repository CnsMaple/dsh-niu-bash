# AGENTS.md

本仓库是 Windows DSH 插件 `dsh-niu-bash`：只做官方 `bash` 到 Niubash 的桥接，并提供 `pwsh` 屏蔽。

## 不变量

- 不注册自有的 shell 工具，不实现后台任务、超时晋升、沙箱或输出渲染；这些能力全部由官方 `dsh-tool-bash` 和 `dsh-bash-sandbox` 提供。
- 包入口为 `lib/index.js`，`cordis.patch.yml` 负责开启官方 bash 行、关闭对应 pwsh 行。
- 卸载清理必须恢复由插件添加的 `PATH` 首项并释放全部 `pwsh` 限制；磁盘上的 `bash.exe` 硬链接可以保留。
- 测试临时文件放在系统临时目录的 `dsh` 子目录，测试结束后清理。

## 验证与提交

- 提交前运行 `npm test`，并确认 `git status --short` 没有测试残留。
- 提交作者使用 GitHub noreply 邮箱，提交说明使用英文 Conventional Commits。
- GitHub issue / PR / 仓库查询使用 `gh` CLI。
