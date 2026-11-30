"""Regenerate every game asset. Usage: python3 tools/asset-generation/generate_all.py"""
from __future__ import annotations

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import backgrounds  # noqa: E402
import characters  # noqa: E402
import environment  # noqa: E402
import font  # noqa: E402
import ui  # noqa: E402

ROOT = HERE.parent.parent
ASSETS = ROOT / 'public' / 'assets'

if __name__ == '__main__':
    for cid in characters.STYLES:
        characters.build(cid, ASSETS / 'characters')
    print('characters ok')
    font.build('font_small', 1, False, ASSETS / 'fonts')
    font.build('font_big', 2, True, ASSETS / 'fonts')
    print('fonts ok')
    environment.build(ASSETS)
    print('environment ok')
    backgrounds.build(ASSETS)
    print('backgrounds ok')
    ui.build(ASSETS)
    print('ui ok')
