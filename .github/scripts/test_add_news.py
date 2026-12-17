import datetime as dt
import json
from pathlib import Path
import re
import tempfile
import unittest

import add_news


class AddNewsTests(unittest.TestCase):
    def setUp(self):
        self.payload = {
            "title": "Community update",
            "author": "Alex Example",
            "text": "A **short** article.",
            "source_language": "en",
            "date": "2026-11-28",
            "source_url": "https://example.org/news/community-update",
        }
        self.normalized = add_news.normalize_payload(self.payload)
        self.translations = {
            language: {
                "title": f"Title {language}",
                "text": f"Article {language}.",
            }
            for language in add_news.LANGUAGES
        }
        self.translations["en"] = {
            "title": self.payload["title"],
            "text": self.payload["text"],
        }
        self.temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self.temp_dir.name)
        for language in add_news.LANGUAGES:
            language_dir = self.root / "news" / language
            language_dir.mkdir(parents=True)
            (language_dir / "manifest.json").write_text(
                json.dumps({"crawledPages": 17, "postCount": 0, "posts": []}),
                encoding="utf-8",
            )

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_creates_localized_posts_and_updates_manifests(self):
        slug = add_news.add_news(
            self.root, self.normalized, "en", self.translations
        )

        self.assertRegex(slug, re.compile(r"^2026-11-28-[0-9a-f]{8}$"))
        for language in add_news.LANGUAGES:
            language_dir = self.root / "news" / language
            manifest = json.loads(
                (language_dir / "manifest.json").read_text(encoding="utf-8")
            )
            self.assertEqual(manifest["postCount"], 1)
            self.assertEqual(manifest["posts"][0]["sourceUrl"], self.payload["source_url"])
            self.assertTrue((language_dir / f"{slug}.md").is_file())
        self.assertIn(self.payload["text"], (self.root / "news/en" / f"{slug}.md").read_text())

    def test_duplicate_source_url_is_a_no_op(self):
        for language in add_news.LANGUAGES:
            manifest_path = self.root / "news" / language / "manifest.json"
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            manifest["posts"].append({"sourceUrl": self.payload["source_url"]})
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")

        self.assertIsNone(
            add_news.add_news(self.root, self.normalized, "en", self.translations)
        )

    def test_rejects_invalid_date(self):
        invalid = dict(self.payload, date="28-11-2026")
        with self.assertRaisesRegex(ValueError, "YYYY-MM-DD"):
            add_news.normalize_payload(invalid)

    def test_source_translation_is_preserved(self):
        response = json.dumps(
            {
                "source_language": "en",
                "translations": {
                    language: {
                        "title": f"Title {language}",
                        "text": f"Article {language}",
                    }
                    for language in add_news.LANGUAGES
                },
            }
        )
        source_language, translations = add_news.parse_model_response(
            response, self.normalized
        )

        self.assertEqual(source_language, "en")
        self.assertEqual(translations["en"]["title"], self.payload["title"])
        self.assertEqual(translations["en"]["text"], self.payload["text"])

    def test_localizes_archive_dates(self):
        date = dt.date(2026, 11, 28)
        self.assertEqual(add_news.format_local_date(date, "de"), "28 Nov.")
        self.assertEqual(add_news.format_local_date(date, "en"), "28 Nov.")
        self.assertEqual(add_news.format_local_date(date, "fr"), "28 nov.")
        self.assertEqual(add_news.format_local_date(date, "it"), "28 nov.")


if __name__ == "__main__":
    unittest.main()
