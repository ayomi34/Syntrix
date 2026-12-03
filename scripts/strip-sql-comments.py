#!/usr/bin/env python3
"""Strip SQL comments while respecting string and dollar-quote literals.

Used to build the deployment copy of a migration for the SQL runner, which
splits statements on its own and must not be handed anything ambiguous.
"""
import sys


def strip_comments(src: str) -> str:
    out = []
    i = 0
    n = len(src)
    # stack of open contexts: "'" for a string literal, "$tag$" for a dollar quote
    stack = []
    while i < n:
        c = src[i]
        if not stack:
            if src.startswith("--", i):
                j = src.find("\n", i)
                i = n if j == -1 else j
                out.append("\n" if i < n else "")
                continue
            if src.startswith("/*", i):
                j = src.find("*/", i + 2)
                i = n if j == -1 else j + 2
                out.append(" ")
                continue
            if c == "'":
                stack.append("'")
                out.append(c)
                i += 1
                continue
            if src.startswith("$$", i):
                stack.append("$$")
                out.append("$$")
                i += 2
                continue
            out.append(c)
            i += 1
            continue

        top = stack[-1]
        if top == "'":
            out.append(c)
            i += 1
            if c == "'":
                if i < n and src[i] == "'":
                    out.append("'")
                    i += 1
                else:
                    stack.pop()
            continue

        # inside a dollar-quoted body
        if src.startswith("--", i):
            j = src.find("\n", i)
            i = n if j == -1 else j
            out.append("\n" if i < n else "")
            continue
        if src.startswith("/*", i):
            j = src.find("*/", i + 2)
            i = n if j == -1 else j + 2
            out.append(" ")
            continue
        if c == "'":
            stack.append("'")
            out.append(c)
            i += 1
            continue
        if src.startswith("$$", i):
            stack.pop()
            out.append("$$")
            i += 2
            continue
        out.append(c)
        i += 1

    return "".join(out)


if __name__ == "__main__":
    path = sys.argv[1]
    target = sys.argv[2]
    with open(path, encoding="utf-8") as handle:
        source = handle.read()
    cleaned = strip_comments(source)
    cleaned = "\n".join(line.rstrip() for line in cleaned.splitlines())
    cleaned = cleaned.strip() + "\n"
    with open(target, "w", encoding="utf-8") as handle:
        handle.write(cleaned)
    print(f"{path} -> {target}: {len(source)} bytes -> {len(cleaned)} bytes")
