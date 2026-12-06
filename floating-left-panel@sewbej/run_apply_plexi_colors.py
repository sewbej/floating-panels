#!/usr/bin/env python3

import os
import subprocess
import sys
import tempfile

# box-shadow
MARKERS = (
    ("/*plexi-color-all*/", "2px 2px 1.2px 0"),
    ("/*plexi-color-shadowshift*/", "2px 0px 1.2px 0"),
)

# start, end, shadow, border
COLORS = {
    "azure":    ("71,163,255,0.05",  "71,163,255,0.05",   "71,163,255,0.3",  "0,5,23,0.4"),
    "cinnamon": ("255,102,25,0.05",   "255,102,25,0.05",   "255,102,25,0.3",  "15,5,0,0.4"),
    "crimson":  ("255,87,129,0.05",   "255,87,129,0.05",   "255,87,129,0.3",  "13,0,3,0.4"),
    "falcon":   ("255,199,219,0.05", "255,199,219,0.05",  "255,199,219,0.3", "13,4,7,0.4"),
    "grey":     ("254,254,254,0.05", "254,254,254,0.05",  "254,254,254,0.3", "10,10,10,0.4"),
    "mint":     ("76,255,160,0.05",   "76,255,160,0.05",   "76,255,160,0.3",  "0,13,6,0.4"),
    "nordic":   ("184,205,255,0.05", "184,205,255,0.05",   "184,205,255,0.3", "4,7,15,0.4"),
    "steel":    ("229,229,254,0.05", "229,229,254,0.05",  "229,229,254,0.3", "8,8,10,0.4"),
    "violet":   ("255,130,255,0.05",  "255,130,255,0.05",   "255,130,255,0.3", "13,0,13,0.4"),
}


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
        sys.exit("Missing argument: theme name plexi")

    theme = sys.argv[1].strip().lower()
    if theme not in COLORS:
        sys.exit(
            f"Unknown theme: {theme!r}. Allowed: {', '.join(COLORS)}"
        )

    start, end, shadow, border = COLORS[theme]

    css_path = os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "stylesheet.css"
    )

    with open(css_path, "r", encoding="utf-8") as f:
        lines = f.read().split("\n")

    found = {marker: 0 for marker, _ in MARKERS}
    for i, line in enumerate(lines):
        for marker, shadow_offset in MARKERS:
            if marker in line:
                indent = line[: len(line) - len(line.lstrip())]
                lines[i] = (
                    f"{indent}background-gradient-start: rgba({start}) !important; "
                    f"background-gradient-end: rgba({end}) !important; "
                    f"box-shadow: {shadow_offset} rgba({shadow}) inset; "
                    f"border-color: rgba({border});{marker}"
                )
                found[marker] += 1
                break

    if not any(found.values()):
        names = ", ".join(marker for marker, _ in MARKERS)
        sys.exit(f"No tags were found: {names}")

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
