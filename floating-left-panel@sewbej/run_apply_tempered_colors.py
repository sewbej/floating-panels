#!/usr/bin/env python3

import os
import subprocess
import sys
import tempfile

# box-shadow
MARKERS = (
    ("/*tempered-color-all*/", "2px 2px 1.2px 0"),
    ("/*tempered-color-shadowshift*/", "2px 0px 1.2px 0"),
)

# start, end, shadow, border
COLORS = {
    "azure":    ("53,122,191,0.2",  "0,13,61,0.4",   "71,163,255,0.4",  "0,5,23,0.8"),
    "cinnamon": ("191,76,19,0.2",   "64,21,0,0.4",   "255,102,25,0.4",  "15,5,0,0.8"),
    "crimson":  ("174,59,90,0.2",   "52,0,14,0.4",   "255,87,129,0.4",  "13,0,3,0.8"),
    "falcon":   ("144,112,124,0.2", "34,13,21,0.4",  "255,199,219,0.4", "13,4,7,0.8"),
    "grey":     ("115,115,115,0.2", "18,18,18,0.4",  "254,254,254,0.4", "10,10,10,0.8"),
    "mint":     ("43,143,90,0.2",   "0,31,15,0.4",   "76,255,160,0.4",  "0,13,6,0.8"),
    "nordic":   ("111,124,154,0.2", "9,17,40,0.4",   "184,205,255,0.4", "4,7,15,0.8"),
    "steel":    ("104,104,115,0.2", "16,16,18,0.4",  "229,229,254,0.4", "8,8,10,0.8"),
    "violet":   ("143,74,143,0.2",  "31,3,31,0.4",   "255,130,255,0.4", "13,0,13,0.8"),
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
        sys.exit("Missing argument: theme name tempered")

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
