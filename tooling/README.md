# 捏捏资产生成工具

当前展示的 6 款捏捏（烤红薯、冰镇西瓜、糖壳草莓、菠萝油、糖葫芦、脆皮炸牛奶）的模型、皮肤贴图和命中数据由脚本程序化生成，格式兼容现有的 `moldSurface / fracture / drape / pulp` 管线。

## 依赖

- Python 3
- Pillow：`pip install pillow`

## 用法

```bash
# 重新生成全部 6 款（同时重写 foodSpans.js、tanghuluMold.js 等共享数据）
python3 tooling/build_foods.py --all

# 只生成某一款（注意：不会重写 foodSpans.js）
python3 tooling/build_foods.py --only melon,berry
```

## 输出

| 输出 | 说明 |
| --- | --- |
| `assets/models/*.bin`、`<pack>/assets/models/*.bin` | 0/2 两个形态的闭合浮雕网格（Int16 量化顶点 + Uint16 索引） |
| `assets/skins/*.png`、`<pack>/assets/skins/*.png` | 顶视平面投影皮肤贴图（RGBA，uv = xy + 0.5） |
| `assets/skins/*_thumb.png` | 底部导航 / 图鉴缩略图 |
| `sweetpotatoSpans.js`、`foodSpans.js`、`friedmilkSpans.js` | 128 行命中轮廓 |
| `sweetpotatoMold.js`、`tanghuluMold.js`、`friedmilkMold.js` | 夹心粒子模具与深度数据 |

`tooling/foodlib.py` 提供两个脚本共用的网格/贴图基础函数；所有随机数均已固定种子，重复运行可得到一致的资产。
