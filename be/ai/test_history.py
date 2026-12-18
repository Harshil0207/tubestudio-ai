from unittest import TestCase
from channel import evidence


def sample():
    titles = ["Design demo", "Design tips", "Editing", "Intro", "Tech"]
    return [dict(id=str(i), title=t, publishedAt=f"2026-01-{i+1:02}T04:00:00Z",
                 views=str(count)) for i, (t, count) in enumerate(zip(titles, [100, 120, 70, 0, 60]))]


class HistoryTests(TestCase):
    def test_medians_use_other_dated_uploads_and_include_zero(self):
        h = evidence(sample()[::-1])["history"]
        self.assertEqual(h["gap"], 1)
        self.assertEqual(h["latest"], "2026-01-05")
        self.assertEqual(h["comparisons"], [
            dict(label="design", selected=["1", "0"], others=["4", "3", "2"],
                 topicMedian=110, otherMedian=60)])

    def test_no_comparison_with_insufficient_or_incomparable_data(self):
        for field, value in [("views", "hidden"), ("publishedAt", "bad"),
                             ("publishedAt", "2026-01-29T04:00:00Z")]:
            videos = sample()
            videos[-1][field] = value
            self.assertFalse(evidence(videos)["history"]["comparisons"])

    def test_sparse_history(self):
        self.assertIsNone(evidence(sample()[:2])["history"]["gap"])
        self.assertIsNone(evidence([])["history"]["latest"])

