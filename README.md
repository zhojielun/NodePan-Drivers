# NodePan-Drivers

[NodePan](https://github.com/zhojielun/NodePan) 的存储驱动，在 NodePan 的「驱动市场」中安装，不需要手动下载。全部驱动见 [DRIVERS.md](DRIVERS.md)。

Storage drivers for [NodePan](https://github.com/zhojielun/NodePan), to be installed in its driver market. See [DRIVERS.md](DRIVERS.md) for the list.

## 目录

| 位置 | 内容 |
|---|---|
| `plugins/` | 驱动源码 |
| `texts.ts` | 驱动文字的中文翻译 |
| `packages/sdk/` | 驱动 SDK，与 NodePan 中的 `packages/sdk` 保持一致 |
| `drivers/`、`index.json` | 由 `pnpm build` 生成，NodePan 直接从这里下载，**不要手工修改** |

## 修改或新增驱动

需要 Node.js 22.13 以上和 pnpm 9。写法见[驱动规范](https://github.com/zhojielun/NodePan/blob/HEAD/docs/PLUGIN_SPEC.md)。

```bash
pnpm install
pnpm check        # 检查所有驱动
pnpm typecheck
pnpm build        # 生成 drivers/ 和 index.json
pnpm run docs     # 更新 DRIVERS.md 中的列表
```

把源码和生成的文件一起提交，推送后几分钟内就能在驱动市场中看到更新。

想发布自己的驱动，可以复制这个仓库，再把仓库地址填到 NodePan 的驱动市场中。

## 说明

大部分驱动移植自 OpenList，没有全部用真实账号验证，重要数据请先小范围试用。

## 许可

[AGPL-3.0](LICENSE)。大部分驱动移植自 [OpenList](https://github.com/OpenListTeam/OpenList)，其他来源见 [NOTICE](NOTICE)。
