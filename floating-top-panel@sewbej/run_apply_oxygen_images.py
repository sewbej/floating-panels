#!/usr/bin/env python3

import os
import re
import subprocess
import sys
import tempfile

MARKERS = ("all", "left", "center", "right")


def reload_theme():
    subprocess.Popen(
        ["cinnamon-dbus-command", "ReloadTheme"],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )


def main():
    if len(sys.argv) < 2:
        sys.exit("Missing argument: theme name oxygen")

    theme = sys.argv[1].strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]+", theme):
        sys.exit(f"Invalid theme name: {theme!r}")

    css_path = os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "stylesheet.css"
    )

    with open(css_path, "r", encoding="utf-8") as f:
        lines = f.read().split("\n")

    changed = False
    for i, line in enumerate(lines):
        for name in MARKERS:
            marker = f"/*oxygen-image-{name}*/"
            if marker in line:
                indent = line[: len(line) - len(line.lstrip())]
                lines[i] = (
                    f'{indent}url("backgrounds/oxygen/{theme}/{name}.webp") '
                    f"9 9 9 9;{marker}"
                )
                changed = True
                break

    if not changed:
        sys.exit("No tags were found /*oxygen-image-...*/")

    # zapis atomowy, żeby nie uszkodzić pliku przy błędzie
    fd, tmp_path = tempfile.mkstemp(
        dir=os.path.dirname(css_path), prefix=".stylesheet-", suffix=".tmp"
    )
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write("\n".join(lines))
        os.chmod(tmp_path, 0o644)
        os.replace(tmp_path, css_path)
    except Exception:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
        raise

    reload_theme()


if __name__ == "__main__":
    main()
