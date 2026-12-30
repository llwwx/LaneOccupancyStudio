<div align="center">

<img src="assets/banner.zh-CN.svg" width="100%" alt="LaneOccupancyStudio · 让重叠的那一刻显形。">

[English](README.md) · **简体中文** · [下载 ZIP](https://github.com/llwwx/LaneOccupancyStudio/archive/refs/heads/main.zip) · [CI](https://github.com/llwwx/LaneOccupancyStudio/actions/workflows/ci.yml) · [反馈问题](https://github.com/llwwx/LaneOccupancyStudio/issues)

**按时间轴检查 CPU 与 GPU 任务，定位重叠时段、首次峰值和同时运行的任务。**

</div>

> **1 分钟上手** · [下载并解压](https://github.com/llwwx/LaneOccupancyStudio/archive/refs/heads/main.zip)，双击 [index.html](index.html)，选择 **Example A · GPU contention**。全程离线。
>
> 流水线示例 A 中，`read` 在 0 到 4 占用 GPU，`fit` 从 3 持续到 9。两者的冲突区间是 **[3, 4)**。切到示例 B，端点刚好相接，同一通道没有冲突。

时间单位须一致。重叠表示同时活动，是否超出容量需结合设备判断。 [查看输入](examples/fixture.json) · [核对结果](examples/contention.json)

<a href="assets/demo.png"><img src="assets/demo.png" alt="3 到 4 之间，GPU 上的 read 与 fit 重叠，CPU 也在执行 scan。" width="100%"></a>

<div align="center">

[使用场景](#使用场景) · [快速开始](#快速开始) · [计算方法](#计算方法) · [输入与输出](#输入与输出) · [适用边界](#适用边界) · [开发验证](#开发验证) · [许可](#许可)

</div>

## 使用场景

任务有时只在部分时段共用设备。示例 A 的整个观测区间内始终有通道忙碌。

- 直接累加工期会重复计算重叠时段。
- 一项结束时另一项恰好开始，容易被误判为冲突。
- 即使每条通道都只执行一项任务，全局并发数也可能大于一。

<img src="assets/concept.zh-CN.svg" alt="从 3 到 4，read 和 fit 同时占用 GPU，scan 在 CPU 上运行。" width="960">

## 快速开始

1. [下载并解压 ZIP](https://github.com/llwwx/LaneOccupancyStudio/archive/refs/heads/main.zip)，在解压目录内双击 [index.html](index.html)。页面可独立离线运行，无需安装 Node.js、注册账号或启动服务器。
2. 选择 **Overlapping lanes**。**Example A** 只剩 GPU。**Example B** 的全局峰值为 2，同通道内没有重叠，因此筛选出的表格为空。
3. 用 **Open JSON** 载入本地 JSON，也可直接修改输入框。点击 **Analyze**，再用 **Download report** 保存 `report.json`。

**读图提示** · 按时间从左往右读。高亮时段有两个任务共用 GPU，第三个任务同时占用 CPU。

[示例 A](examples/fixture.json) · [示例 B](examples/variant.json) · [浏览器截图](assets/demo.png)

<img src="assets/demo.zh-CN.svg" alt="Node.js · fixture.json · 并发峰值 · 示例 A" width="960">

### 定位重叠区间

在 **Example A** 下点击 **Save contention.json**，即可单独下载[示例明细](examples/contention.json)。**Download report** 仍导出原版 v1 报告。

按通道扫描并合并并发数至少为 2 的相邻区间。`peak_at` 指首次达到峰值的时刻。即使峰值大于 2，`witnesses` 也只列当时运行的两个任务。显示筛选不改变下载内容，零时长事件不占用通道。

用 Node.js 22 或更高版本在仓库根目录调用 `contentionWindows`，核对示例 A 的 `windows[0].peak`，预期输出 `2`。

```sh
node -p "require('./core.cjs').contentionWindows(require('./examples/fixture.json')).windows[0].peak"
```

## 计算方法

区间为左闭右开 `[start, end)`。扫描到同一时刻时，一次性合并所有开始与结束事件。负载大于零计入忙碌时长，超过一计入重叠时长。

全局跨度从最早开始到最晚结束。零时长事件可能拉长跨度，但不会增加负载。筛选只改变 `details.visible`。

在仓库根目录使用 Node.js 22 或以上版本运行以下命令。

```sh
node -p "JSON.stringify(require('./core.cjs').analyze(require('./examples/fixture.json'), 'all').summary)"
```

可把以下代码保存为仓库根目录的 `check.cjs`，运行 `node check.cjs` 接入 CI。断言针对示例 A，换数据时应相应调整。

```js
const { analyze } = require('./core.cjs');
const data = require('./examples/fixture.json');
const r = analyze(data, 'all');
console.log(r.summary);
if (r.summary.peak_concurrency !== 3 || r.summary.busy_any !== 9) process.exitCode = 1;
```

## 输入与输出

| 字段 | 约束 |
| --- | --- |
| `intervals` | 1–5,000 条记录，时间单位统一。 |
| `id / lane` | 均为非空字符串。ID 须在所有通道间唯一。 |
| `start / end` | 有限数值且 `0 ≤ start ≤ end`。 |

**Display** · `all` · `overlap`. 网页初始值为 `'all'`，API 默认值为 `'all'`。

示例 A 是完整的输入对象。调用 `analyze` 时把控件值作为第二个参数传入。

```json
{
  "intervals": [
    {
      "id": "read",
      "lane": "GPU",
      "start": 0,
      "end": 4
    },
    {
      "id": "fit",
      "lane": "GPU",
      "start": 3,
      "end": 9
    },
    {
      "id": "scan",
      "lane": "CPU",
      "start": 1,
      "end": 5
    },
    {
      "id": "save",
      "lane": "CPU",
      "start": 7,
      "end": 9
    }
  ]
}
```

[预期报告](examples/fixture.report.json) 的版本为 `schema_version: 1`，包含 `summary`、`details` 和 `artifact`。`summary` 给出跨度、并发峰值、任一通道忙碌的总时长和空闲时长。`details.lanes` 保留完整区间和逐通道汇总。时间线最多绘制 100 个区间。此工具只导出报告，`artifact` 为 `null`。

## 适用边界

重叠只表示记录中的任务同时运行。排队原因和硬件实际利用率需另行测量。请按需要观察的资源划分通道。

示例使用合成数据。浏览器打开的文件上限为 3,000,000 字节。输入在当前标签页内处理，导出的报告可能包含输入值。请使用唯一的 JSON 键和有限数值。编辑器使用 JavaScript 的 `JSON.parse`，重复键只保留最后一个值。

## 开发验证

<img src="assets/badges.zh-CN.svg" alt="Node.js 22+ · 0BSD">

[CI](.github/workflows/ci.yml) 覆盖 Linux、Windows、macOS 及 Node.js 22、24，无需安装第三方包。

```sh
npm test
npm run build
git diff --exit-code -- index.html
npm pack --dry-run
```

修改 [core.cjs](core.cjs) 或 [src](src/) 后，重新生成并一同提交 [index.html](index.html)。在干净的检出目录运行上述检查，可发现生成页与源码不同步的问题。反馈问题时请附最小合成示例。

[测试](tests/) · [贡献指南](CONTRIBUTING.md) · [更新记录](CHANGELOG.md)

## 许可

[0BSD](LICENSE)
