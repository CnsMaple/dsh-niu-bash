# 随包回退二进制 flash-sh.exe 的哈希与版本维护

**适用范围**：仅 `engine: "flash-sh"` 使用的随包文件 `vendor/win32-x64/flash-sh.exe`。默认 `engine: "niu"` 使用外部独立安装的 Niubash，升级 Niubash 用其官方安装器即可，与本文件无关。

## 三处哈希一致（缺一不可）

`engine: "flash-sh"` 启动时会 fail-closed 校验随包 exe：SHA-256 不匹配或哈希文件缺失会直接拒绝注册。替换 `vendor/win32-x64/flash-sh.exe` 后必须同步更新：

1. `vendor/win32-x64/flash-sh.exe.sha256`：写新 exe 的小写十六进制 SHA-256。
2. `scripts/check-flash-sh.ps1` 中的 `$ExpectedSha256 = '<64位小写hex>'`。

验证命令：

```sh
node test/version.mjs
node -e "process.env.FLASH_SH_TEST_BIN='vendor/win32-x64/flash-sh.exe'; import('./test/run.mjs')"
```

- 完成标准：`version.mjs` 退出码为 `0` 且三处哈希一致、`--version` 与脚本内记录的 flash-sh 内核版本一致。

## 插件版本与内核版本的关系

`package.json` 的 `version` 是插件封装版本（当前 `1.2.0`），不等于随包 `flash-sh.exe` 内核版本（由 exe `--version` 给出）。`test/version.mjs` 只核对 ps1 脚本中标注的内核版本与 exe 实际 `--version` 一致，不要求等于 `package.json.version`。

## 第三方许可同步

若替换的 `flash-sh.exe` 链接了不同 Rust crate 或版本，同步核对 `THIRD_PARTY_LICENSES.md`、`THIRD_PARTY_LICENSE_TEXTS.txt` 与 `NOTICE` 中的 crate 清单，保持许可随包完整。
