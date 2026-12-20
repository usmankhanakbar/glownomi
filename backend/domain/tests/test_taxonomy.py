"""The scraper's product types must match the Explore menu, label for label."""

import re
import unittest
from pathlib import Path

from domain import taxonomy

EXPLORE_TS = Path(__file__).resolve().parents[3] / "frontend" / "src" / "components" / "layout" / "explore-categories.ts"


class TaxonomyTests(unittest.TestCase):
    @unittest.skipUnless(EXPLORE_TS.exists(), "frontend folder not next to backend")
    def test_labels_match_the_explore_menu(self):
        source = EXPLORE_TS.read_text(encoding="utf-8")
        body = source[source.index("EXPLORE_CATEGORIES"):source.index("export const finderSearchHref")]
        labels = re.findall(r'label:\s*"([^"]+)"', body)
        # preview("A", "B", ...) lists
        for args in re.findall(r"preview\(([^)]*)\)", body, re.S):
            labels += re.findall(r'"([^"]+)"', args)
        self.assertEqual(sorted(labels), sorted(item.label for item in taxonomy.ITEMS))

    def test_ids_are_slugs_of_labels(self):
        self.assertEqual(taxonomy.BY_ID["bb-cc-tinted-moisturizers"].label, "BB, CC, Tinted Moisturizers")
        self.assertEqual(taxonomy.BY_ID["gel-pomade-wax"].section, "Haircare")
        self.assertFalse(taxonomy.BY_ID["other-face-makeup"].scrapable)

    def test_term_matching_ignores_accents_and_hyphens(self):
        removers = taxonomy.BY_ID["makeup-removers"]
        self.assertTrue(taxonomy.mentions_term(removers, "Lotion Démaquillante douce"))
        self.assertTrue(taxonomy.mentions_term(removers, "Make up remover"))
        self.assertFalse(taxonomy.mentions_term(taxonomy.BY_ID["fragrances"], "Crème sans parfum"))
        self.assertFalse(taxonomy.fits_section(taxonomy.BY_ID["serums"], "Repair hair serum"))


if __name__ == "__main__":
    unittest.main()
