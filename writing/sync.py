"""Refresh published article links on demand and build the static homepage."""

import argparse
import html
import json
import re
import subprocess
import unicodedata
import xml.etree.ElementTree as ET
from pathlib import Path
from textwrap import indent

HERE = Path(__file__).resolve().parent
CATALOG = HERE / "articles.json"
PAGE = HERE.parent / "index.html"
LIBRARY = Path.home() / "Documents/社交矩阵/10-内容库"
CLI = Path.home() / "Library/Application Support/zhihu-cli/current/zhihu-cli"
SUB = r"https://haozhewu\.substack\.com/p/[\w-]+"
# Posts written before the rename still link their translations through the old host.
OLD_SUB = "https://wonmacro.substack.com/"
URLS = {
    "知乎": r"https://zhuanlan\.zhihu\.com/p/\d+",
    "公众号": r"https://mp\.weixin\.qq\.com/s/[\w-]+",
    "X": r"https://x\.com/Warren_Wu1/status/\d+",
    "Substack 中文": SUB,
    "Substack EN": SUB,
    "LinkedIn": r"https://www\.linkedin\.com/(?:pulse|posts)/[\w%.-]+/",
}


def key(text):
    """Ignore punctuation, spacing, case and full-width variants."""
    return "".join(c for c in unicodedata.normalize("NFKC", text).casefold() if c.isalnum())


def index(rows):
    """Reject overlapping titles, aliases and permalinks before writing anything."""
    owners = {}
    for row in rows:
        if not row["links"] or not all(row[k].strip() for k in ("title", "topic", "summary")):
            raise ValueError(f"Incomplete entry: {row['title']}")
        for platform, url in row["links"].items():
            if platform not in URLS or not re.fullmatch(URLS[platform], url):
                raise ValueError(f"Invalid {platform} permalink for {row['title']}")
        names = {key(t) for t in [row["title"], *row.get("aliases", [])]}
        for value in [*names, *row["links"].values()]:
            if not value or value in owners:
                raise ValueError(f"Duplicate or empty article key: {value}")
            owners[value] = row
    return owners


def attach(row, platform, url):
    """Never overwrite an existing edition with a different link."""
    if platform in row["links"] and row["links"][platform] != url:
        raise ValueError(f"Conflicting {platform} links: {row['title']}")
    if platform not in row["links"]:
        print(f"+ {row['title']} · {platform} {url}")
        row["links"][platform] = url


def canon(url):
    """Drop the query string and move old-host links to the current host."""
    url = url.split("?")[0]
    return "https://haozhewu.substack.com/" + url[len(OLD_SUB):] if url.startswith(OLD_SUB) else url


def substack(xml):
    """Pair editions only if a translation link points to another live feed entry."""
    posts = {}
    for item in ET.fromstring(xml).findall("./channel/item"):
        url = canon(item.findtext("link", ""))
        title = item.findtext("title", "").strip()
        if re.fullmatch(SUB, url) and title:
            body = item.findtext("{http://purl.org/rss/1.0/modules/content/}encoded", "")
            posts[url] = (title, html.unescape(body[:2000]))
    if not posts:
        raise ValueError("No Substack posts found")
    pairs = {}
    for url, (_, body) in posts.items():
        for target, label in re.findall(r'<a [^>]*href="([^"]+)"[^>]*>([^<]+)</a>', body):
            target = canon(target)
            if target not in posts or target == url:
                continue
            if not re.fullmatch(r"Read (in English|the English edition)|阅读中文版", label.strip(), re.I):
                continue
            for left, right in ((url, target), (target, url)):
                if pairs.setdefault(left, right) != right:
                    raise ValueError(f"Ambiguous translations for {left}")
    seen = set()
    for url in posts:
        if url in seen:
            continue
        group = [url, pairs[url]] if url in pairs else [url]
        seen.update(group)
        yield [(posts[u][0], "Substack 中文" if re.search("[一-龥]", posts[u][0])
                else "Substack EN", u) for u in group]


def zhihu():
    """Fetch own article metadata only, following the API's pagination cursor."""
    offset = 0
    while True:
        cmd = [CLI, "me", "contents", "--type", "article", "--sort", "ts",
               "--order", "desc", "--offset", str(offset), "--limit", "20"]
        response = json.loads(subprocess.check_output(cmd, timeout=30))
        if response["Code"] != 0:
            raise ValueError(f"Zhihu error {response['Code']}")
        data = response["Data"]
        for item in data["Items"]:
            if item["ContentType"] == "article":
                yield [(item["Title"], "知乎", item["Url"])]
        paging = data["Paging"]
        if paging["IsEnd"]:
            return
        cursor = int(paging["NextOffset"])
        if cursor <= offset:
            raise ValueError("Invalid Zhihu cursor")
        offset = cursor


def merge(rows, groups):
    """Fill known articles. Report new work for editorial classification."""
    owners = index(rows)
    pending = []
    for group in groups:
        matches = [owners[k] for title, _, url in group for k in (url, key(title)) if k in owners]
        if not matches:
            pending.append(group)
            continue
        row = matches[0]
        if any(match is not row for match in matches):
            raise ValueError(f"Cross-article conflict: {group}")
        for title, platform, url in group:
            attach(row, platform, url)
            owners[url] = row
            if key(title) not in owners:
                row.setdefault("aliases", []).append(title)
                owners[key(title)] = row
    return pending


def local_editions(rows, library):
    """Use publication records anchored by a known article, never bare draft URLs."""
    if not library.is_dir():
        raise FileNotFoundError(library)
    owners = index(rows)
    for filename in ("来源与定位.md", "选题说明.md"):
        for path in sorted(library.glob("*/" + filename)):
            text = path.read_text()
            links = {}
            for line in re.split(r"[。；\n]", text):
                if re.search(r"未发布|未发表|待发表|已删除|已撤回", line):
                    continue
                if "公众号" in line and re.search(r"已发|发表|发布成功", line):
                    links.setdefault("公众号", set()).update(re.findall(URLS["公众号"], line))
                if re.search(r"\[X [^]]*长文\]\(https://x\.com/", line) and "发布" in line:
                    links.setdefault("X", set()).update(re.findall(
                        r"\[X [^]]*长文\]\((" + URLS["X"] + r")\)", line))
            if not any(links.values()):
                continue
            anchors = re.findall(SUB + "|" + URLS["知乎"], text)
            matches = [owners[u] for u in anchors if u in owners]
            if not matches or any(m is not matches[0] for m in matches):
                print("Review publication record:", path.parent.name)
                continue
            for platform, urls in links.items():
                for url in urls:
                    attach(matches[0], platform, url)


def article_list(rows):
    """Render the same title, topic and edition links in both parts of the list."""
    lines = ['<ul class="writing" lang="zh-CN">']
    for row in rows:
        topic, title, summary = (html.escape(row[k]) for k in ("topic", "title", "summary"))
        editions = [(p, row["links"][p]) for p in URLS if p in row["links"]]
        platform = row.get("featured") or editions[0][0]
        url = row["links"][platform]
        lines.extend([
            f'    <li data-topic="{topic}">',
            '        <div>',
            f'            <a class="title" href="{url}" data-edition="{platform}">{title}</a>',
            f'            <div class="summary"><span class="topic">{topic}</span>{summary}</div>',
            '        </div>',
            '        <span class="editions">',
        ])
        for platform, url in editions:
            lines.append(f'            <a href="{url}" data-edition="{platform}" '
                         f'aria-label="{title} · {platform}">{platform}</a>')
        lines.extend(['        </span>', '    </li>'])
    return "\n".join(lines + ["</ul>"])


def render(rows):
    """Keep the chosen articles visible even when new posts arrive."""
    index(rows)
    featured = [row for row in rows if row.get("featured")] or rows[:2]
    rest = [row for row in rows if row not in featured]
    parts = [article_list(featured)]
    if rest:
        label = "article" if len(rest) == 1 else "articles"
        parts.extend([
            '<details class="more-items">',
            f'    <summary><span>Show {len(rest)} more {label}</span>'
            '<span>Show fewer articles</span></summary>',
            indent(article_list(rest), " " * 4),
            '</details>',
        ])
    return indent("\n".join(parts), " " * 12)


def main():
    """Run one local build or check for publications before building."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sync", action="store_true", help="Read live sources and publication notes")
    parser.add_argument("--check", action="store_true", help="Fail on stale output without writing")
    args = parser.parse_args()
    original = CATALOG.read_text()
    rows = json.loads(original)
    if args.sync:
        xml = subprocess.check_output(["curl", "--compressed", "-fsSL", "--max-time", "60",
                                       "--retry", "1", "https://haozhewu.substack.com/feed"])
        pending = merge(rows, [*substack(xml), *zhihu()])
        local_editions(rows, LIBRARY)
        for group in pending:
            print("Review new article:", group)
    page = PAGE.read_text()
    start, end = "<!-- writing:start -->", "            <!-- writing:end -->"
    if page.count(start) != 1 or page.count(end) != 1 or page.index(start) >= page.index(end):
        raise ValueError("Missing or ambiguous homepage markers")
    updated = page.split(start)[0] + start + "\n" + render(rows) + "\n" + end + page.split(end)[1]
    catalog = json.dumps(rows, ensure_ascii=False, indent=2) + "\n"
    for path, old, new in [(CATALOG, original, catalog), (PAGE, page, updated)]:
        if new != old:
            if args.check or path.read_text() != old:
                raise SystemExit(f"Changed: {path.name}")
            path.write_text(new)
            print("Updated", path.name)
    print(len(rows), "articles,", sum(len(row["links"]) for row in rows), "editions")


if __name__ == "__main__":
    main()
