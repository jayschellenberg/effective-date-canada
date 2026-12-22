"""Build site/methodology.html from docs/methodology.md.

A small converter for the Markdown the methodology uses: headings, paragraphs,
bullet lists, pipe tables, inline code and links. It is not a general parser.
"""

from __future__ import annotations

import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "docs" / "methodology.md"
TARGET = ROOT / "site" / "methodology.html"


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def _inline(text: str) -> str:
    out = html.escape(text, quote=False)
    out = re.sub(r"`([^`]+)`", r"<code>\1</code>", out)
    out = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r'<a href="\2">\1</a>', out)
    return out


def body(md: str) -> tuple[str, list[tuple[str, str]]]:
    lines = md.splitlines()
    out: list[str] = []
    toc: list[tuple[str, str]] = []
    i = 0
    while i < len(lines):
        line = lines[i]
        if not line.strip() or line.startswith("# "):
            i += 1
            continue
        if line.startswith("## "):
            title = line[3:].strip()
            toc.append((_slug(title), title))
            out.append(f'<h2 id="{_slug(title)}">{_inline(title)}</h2>')
            i += 1
        elif line.startswith("### "):
            out.append(f"<h3>{_inline(line[4:].strip())}</h3>")
            i += 1
        elif line.startswith("- "):
            items = []
            while i < len(lines) and lines[i].startswith("- "):
                items.append(f"<li>{_inline(lines[i][2:].strip())}</li>")
                i += 1
            out.append("<ul>" + "".join(items) + "</ul>")
        elif line.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")])
                i += 1
            head, rest = rows[0], [r for r in rows[1:] if not set("".join(r)) <= set("-: ")]
            th = "".join(f'<th scope="col">{_inline(c)}</th>' for c in head)
            trs = "".join("<tr>" + "".join(f"<td>{_inline(c)}</td>" for c in r) + "</tr>" for r in rest)
            out.append(f'<table class="data-table"><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table>')
        else:
            para = []
            while i < len(lines) and lines[i].strip() and not lines[i].startswith(("#", "- ", "|")):
                para.append(lines[i].strip())
                i += 1
            out.append(f"<p>{_inline(' '.join(para))}</p>")
    return "\n".join(out), toc


# The site's build revision, as in site/index.html. Change both together.
REVISION = "2026-12-22b"


def page(md: str) -> str:
    content, toc = body(md)
    items = "".join(f'<li><a href="#{s}">{html.escape(t)}</a></li>' for s, t in toc)
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Effective Date Canada: methodology and sources</title>
  <meta name="description" content="How each figure on Effective Date Canada is built, and where the data comes from.">
  <meta name="color-scheme" content="light dark">
  <link rel="icon" href="favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="css/base.css?r={REVISION}">
  <link rel="stylesheet" href="css/print.css?r={REVISION}" media="print">
</head>
<body>
  <!-- Generated from docs/methodology.md by `python -m ed docs`. Do not edit by hand. -->
  <a class="skip-link" href="#main">Skip to content</a>
  <div class="page">
    <header class="masthead">
      <div class="masthead-inner">
        <p class="wordmark"><a href="index.html">Effective Date <span class="wordmark-place">Canada</span></a></p>
        <nav class="site-nav" aria-label="Pages">
          <ul>
            <li><a href="index.html">Market conditions</a></li>
            <li><a href="benchmarks.html">Expense benchmarks</a></li>
            <li><a href="methodology.html" aria-current="page">Methodology</a></li>
          </ul>
        </nav>
      </div>
    </header>
    <main id="main" tabindex="-1">
      <header class="page-head">
        <h1>Methodology and sources</h1>
        <p class="dek">How each figure is built, and where the data comes from.</p>
        <p class="reference-note">For reference only. Please check and cite the original sources, not this site.</p>
      </header>
      <div class="doc-layout">
        <nav class="toc" aria-labelledby="toc-title"><h2 id="toc-title">Contents</h2><ol>{items}</ol></nav>
        <div class="prose">
{content}
        </div>
      </div>
    </main>
    <footer class="site-footer">
      <p>This site reports public data. It is not an appraisal and does not replace an appraiser&rsquo;s own market analysis.</p>
      <p>Construction price indexes, commercial rents and building permits are adapted from Statistics Canada under the Statistics Canada Open Licence. This does not constitute an endorsement by Statistics Canada of this product. Rental vacancy and rent figures are adapted from Canada Mortgage and Housing Corporation&rsquo;s Rental Market Survey, as loaded into Statistics Canada tables 34-10-0127-01 and 34-10-0133-01, under the <a href="https://www.cmhc-schl.gc.ca/about-us/terms-conditions/hmip-terms-conditions">CMHC Licence Agreement for the Use of Data</a>; use of those figures is subject to that agreement. This does not constitute an endorsement by Canada Mortgage and Housing Corporation of this product. Bank of Canada content is used under the Bank&rsquo;s terms of use; the Bank does not endorse this site.</p>
      <p>Adapted from <a href="https://github.com/justincgohn/effective-date">Effective Date</a> by Justin C Gohn (MIT licence).</p>
    </footer>
  </div>
</body>
</html>
"""


def build() -> Path:
    TARGET.write_text(page(SOURCE.read_text(encoding="utf-8")), encoding="utf-8")
    return TARGET
