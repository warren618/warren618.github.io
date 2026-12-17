"""Regression tests for cross-platform article identity."""

import json
import tempfile
import unittest
from pathlib import Path

import sync


class WritingTest(unittest.TestCase):
    def setUp(self):
        self.row = dict(title="AI 教育", topic="教育", summary="大学与 AI",
                        links={"知乎": "https://zhuanlan.zhihu.com/p/123"})

    def test_alias_and_platform_collisions(self):
        other = dict(self.row, title="AI教育！", links={"公众号": "https://mp.weixin.qq.com/s/ABC"})
        with self.assertRaises(ValueError):
            sync.index([self.row, other])
        with self.assertRaises(ValueError):
            sync.index([self.row, dict(self.row, title="青年")])
        with self.assertRaises(ValueError):
            sync.merge([self.row], [[("ＡＩ教育", "知乎", "https://zhuanlan.zhihu.com/p/456")]])
        with self.assertRaises(ValueError):
            sync.index([dict(self.row, links={"X": "https://x.com/compose/articles/edit/123"})])

    def test_translation_does_not_merge_related_articles(self):
        prefix = "https://haozhewu.substack.com/p/"
        xml = """<rss xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>
        <item><title>AI教育</title><link>{0}zh</link><content:encoded><![CDATA[
        <a href="{1}en?r=1">Read in English</a><a href="{0}one">第一期</a>
        ]]></content:encoded></item>
        <item><title>Teaching</title><link>{0}en</link></item>
        <item><title>Part One</title><link>{0}one</link></item>
        </channel></rss>""".format(prefix, "https://wonmacro.substack.com/p/")
        groups = list(sync.substack(xml))
        for _ in range(2):
            pending = sync.merge([self.row], groups)
            self.assertEqual(pending, [[("Part One", "Substack EN", prefix + "one")]])
            self.assertEqual(len(self.row["links"]), 3)
            self.assertEqual(self.row["aliases"], ["Teaching"])
            self.assertEqual(sync.render([self.row]).count("<li "), 1)

    def test_mixed_publication_log(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "work"
            path.mkdir()
            (path / "来源与定位.md").write_text(
                "[知乎](https://zhuanlan.zhihu.com/p/123)。X 英文帖已删除。"
                "[X 中文长文](https://x.com/Warren_Wu1/status/123)发布；"
                "[公众号文章](https://mp.weixin.qq.com/s/ABC)发表。"
                "X 引流帖 https://x.com/Warren_Wu1/status/999 已发。")
            sync.local_editions([self.row], path.parent)
            self.assertEqual(self.row["links"]["X"], "https://x.com/Warren_Wu1/status/123")
            self.assertEqual(self.row["links"]["公众号"], "https://mp.weixin.qq.com/s/ABC")

    def test_featured_articles_keep_their_primary_links(self):
        rows = json.loads(sync.CATALOG.read_text())
        # A newer post and a new edition must not displace either chosen title.
        featured = [row for row in rows if row.get("featured")]
        self.assertEqual(len(featured), 2)
        featured[1]["links"]["知乎"] = "https://zhuanlan.zhihu.com/p/456"
        output = sync.render([self.row, *rows])
        visible, more = output.split("<details")
        self.assertEqual(visible.count("<li "), 2)
        self.assertIn('class="title" href="https://zhuanlan.zhihu.com/p/2115961485889386480"', visible)
        self.assertIn('class="title" href="https://mp.weixin.qq.com/s/s_J9pfLxMoXvuGQPDmdUsQ"', visible)
        self.assertIn(f"Show {len(rows) - 1} more articles", more)
        self.assertEqual(more.count("<li "), len(rows) - 1)
        self.assertNotIn("<details", sync.render(featured))

    def test_live_catalog(self):
        rows = json.loads(sync.CATALOG.read_text())
        output = sync.render(rows)
        self.assertIn(output, sync.PAGE.read_text())
        self.assertEqual(output.count("<li "), len(rows))
        self.assertNotIn("compose/", output)
        for row in rows:
            primary = row.get("featured") or next(p for p in sync.URLS if p in row["links"])
            self.assertEqual(output.count(f'class="title" href="{row["links"][primary]}"'), 1)


if __name__ == "__main__":
    unittest.main()
