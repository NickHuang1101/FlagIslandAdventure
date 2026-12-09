#!/usr/bin/env python3
"""Restore the rescued Flag Island Adventure source bundle from GitHub chunks."""

from __future__ import annotations

import base64
import zipfile
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
RECOVERY = ROOT / "recovery"
PART_PATTERN = "FlagIslandAdventure-source-only.zip.b64.part*"
BUNDLE = ROOT / "FlagIslandAdventure-source-only.zip"
OUTPUT_DIR = ROOT / "recovered-source"


def main() -> None:
    parts = sorted(RECOVERY.glob(PART_PATTERN))
    if not parts:
        raise SystemExit(f"找不到救援包分段：{RECOVERY / PART_PATTERN}")

    encoded = "".join(part.read_text(encoding="ascii").strip() for part in parts)
    try:
        data = base64.b64decode(encoded, validate=True)
    except Exception as exc:
        raise SystemExit(f"Base64 分段解碼失敗：{exc}") from exc

    BUNDLE.write_bytes(data)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    try:
        with zipfile.ZipFile(BUNDLE) as archive:
            bad_member = archive.testzip()
            if bad_member:
                raise SystemExit(f"ZIP CRC 檢查失敗：{bad_member}")

            # Prevent path traversal if the archive is ever replaced.
            for member in archive.namelist():
                path = PurePosixPath(member)
                if path.is_absolute() or ".." in path.parts:
                    raise SystemExit(f"ZIP 中含有不安全路徑：{member}")

            archive.extractall(OUTPUT_DIR)
    except zipfile.BadZipFile as exc:
        raise SystemExit(f"還原後不是有效 ZIP：{exc}") from exc

    print(f"已還原 {len(parts)} 個分段")
    print(f"ZIP：{BUNDLE}")
    print(f"原始碼：{OUTPUT_DIR}")
    print("內容：index.html、game.js、game.css、star-island.js 與兩份交接文件")


if __name__ == "__main__":
    main()
