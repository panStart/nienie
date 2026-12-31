#!/usr/bin/env python3
"""统一生成当前 6 款捏捏的程序化资产（网格 / 皮肤 / 缩略图 / 命中轮廓 / 模具）。

用法:
    python3 tooling/build_foods.py --all
    python3 tooling/build_foods.py --only sweetpotato,melon,berry,melonpan,tanghulu,friedmilk

依赖: Pillow（pip install pillow）。全部随机数均已固定种子，可重复生成相同资产。
注意: foodSpans.js / tanghuluMold.js 仅在四款 foods 同时生成（--all）时重写。
"""
import argparse, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

ALL = ['sweetpotato', 'melon', 'berry', 'melonpan', 'tanghulu', 'friedmilk']
FOODS = ['melon', 'berry', 'melonpan', 'tanghulu']


def main():
    parser = argparse.ArgumentParser(description='生成捏捏程序化资产')
    parser.add_argument('--all', action='store_true', help='生成全部 5 款并重写共享数据')
    parser.add_argument('--only', default='', help='逗号分隔的款式名: ' + ', '.join(ALL))
    args = parser.parse_args()
    if args.all:
        selected = ALL
    else:
        selected = [s.strip() for s in args.only.split(',') if s.strip()]
        if not selected:
            parser.error('请使用 --all 或 --only 指定款式')
        bad = [s for s in selected if s not in ALL]
        if bad:
            parser.error('未知款式: ' + ', '.join(bad))

    if 'sweetpotato' in selected:
        import make_sweetpotato
        make_sweetpotato.main()

    if 'friedmilk' in selected:
        import make_friedmilk
        make_friedmilk.main()

    foods = [n for n in selected if n in FOODS]
    if foods:
        import make_foods
        # 四款全部生成时会同时重写 foodSpans.js 与 tanghuluMold.js
        if len(foods) == len(FOODS):
            make_foods.main(FOODS)
        else:
            make_foods.main(foods)


if __name__ == '__main__':
    main()
