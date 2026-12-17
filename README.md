# dsh-session-system-monitor

为 DeepSeek Harness 的右侧会话面板增加一个 **系统监控** 分区。它和“环境”“子智能体”“后台任务”（Environment / Subagents / Background jobs）在同一个面板里，默认排在“环境”之后。

A System monitor section for the DeepSeek Harness Session panel, showing live CPU, memory, fixed disks, GPU, and network speed.

## 功能

- CPU 使用率、处理器型号与逻辑核心数
- 内存使用率、已用 / 总容量
- 每个固定盘的盘符、卷标、使用率、已用 / 总容量
- 每块 GPU 的使用率、名称、显存、温度和功耗
- 实时下载 / 上传速度，并标明所有网络接口合计
- 每 2 秒自动刷新，带加载、不可用与数据过期提示

## 安装

需要 DeepSeek Harness 0.3.x（`engines.dsh: ^0.3.0-rc.3`）。

### 从插件市场（发布后）

在 DSH 的 **插件 → 发现**（**Plugins → Discover**）搜索 `dsh-session-system-monitor`，打开详情后点 **安装**。

### 通过命令行

```sh
dsh plugin add dsh-session-system-monitor
```

安装到指定 profile：

```sh
dsh plugin --profile <profile> add dsh-session-system-monitor
```

也可以直接从 GitHub 安装：

```sh
dsh plugin add github:Ruffianjiang/dsh-session-system-monitor
```

### 从本地目录

在 DSH 的 **插件 → 添加插件** 里选择本目录，或者在这个目录的上一级运行：

```sh
dsh plugin add ./dsh-session-system-monitor
```

## 使用

1. 打开一个会话。
2. 点击会话标题栏中的会话面板按钮，展开右侧面板。
3. 找到 **系统监控** 分区（位于“环境”之后，与“子智能体”“后台任务”同列）。
4. 可以点击分区标题行折叠或展开；分区也支持拖拽调整顺序。

### English quick start

Open a session, click the Session panel button in the conversation header, and find the **System monitor** section. To install after publishing, search for `dsh-session-system-monitor` under **Plugins → Discover**, or run `dsh plugin add dsh-session-system-monitor`.

## 数据来源

- Host 每 1.5 秒在本机采样一次；界面每 2 秒读取最新快照。
- CPU 与内存来自 `node:os`；磁盘容量来自 Node 的 `statfs`。
- Windows 上通过 `nvidia-smi` 读取 GPU 的使用率、显存、温度与功耗；没有 `nvidia-smi` 时只显示通过 WMI 检测到的显卡名称。
- Windows 网速是 `Get-NetAdapterStatistics` 中所有网络接口的合计速率；Linux 读取 `/proc/net/dev`。其他平台暂无网络速率数据。
- 磁盘列表在 Windows 上仅包含固定盘（`DriveType=3`）；其他平台显示 `/`。
- 所有采样都在本机完成，不发送到网络。快照接口要求已认证的 owner 会话，其他访问者会收到 403。

## 状态与限制

- 首个真实快照准备好之前分区显示“正在读取”；GPU 检测在后台进行，不阻塞 CPU、内存和磁盘首次显示。
- 网络或 GPU 子采样失败时会清除旧读数并显示“不可用” / “—”，下个采样周期自动重试。
- Windows 网速辅助进程超过 6 秒没有新输出时会被判为卡住，插件会清除旧速率并自动重启它。
- 分区底部显示“实时 · 每 2 秒刷新”；快照过期或请求失败时改为“数据未更新，正在重试”。
- 非 NVIDIA 显卡没有实时利用率，只显示名称。
- 网速是所有网卡（含虚拟网卡）的合计值，因此隧道或虚拟交换机流量可能被重复计入。
- 当前版本在 Windows 11、NVIDIA RTX 3070 Ti 上实际调用过 Host 采样器；Linux 网速解析有单元测试，其他平台未实机运行。
- 禁用或卸载插件会停止采样、移除路由，并移除会话面板中的系统监控分区。

## 数据接口

`GET /system-monitor/snapshot` 返回 JSON 快照，包含：

```json
{
  "ts": 0,
  "ready": true,
  "stale": false,
  "cpu": { "model": "", "cores": 16, "percent": 12.3 },
  "memory": { "totalBytes": 0, "usedBytes": 0, "freeBytes": 0, "percent": 0 },
  "disks": [],
  "gpu": { "source": "nvidia-smi", "gpus": [], "error": false },
  "network": { "downBps": null, "upBps": null, "supported": true, "error": false }
}
```

## 开发与测试

无需安装依赖；在 Node.js 24 上验证过：

```sh
node --test test/monitor.test.mjs
```

## 提交到 DSH.SO 插件市场（维护者）

1. 将本目录推送到公开 GitHub 仓库 `Ruffianjiang/dsh-session-system-monitor`，并给仓库添加 `dsh-plugin` 话题。
2. 在 <https://www.dsh.so/zh/submit/> 粘贴仓库地址或 npm 包名 `dsh-session-system-monitor`，完成检查后提交。
3. npm 发布（可选）：`npm publish`。发布前把 GitHub 用户名/仓库名改成实际值，并同步 `package.json`、`README.md`、`cordis.patch.yml` 与 `client.js` 中的引用。

仓库已包含公开包名、SPDX 许可证、`dsh` 清单与 `engines.dsh`、README 安装说明和 `dsh-plugin` 关键词。

## License

[MIT](LICENSE) © 2026 Ruffianjiang
