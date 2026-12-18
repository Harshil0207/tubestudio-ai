from unittest import TestCase
from studio import compare, local_ideas, outline, prompt


class Planning(TestCase):
    def test_templates_and_exclusions(self):
        data = dict(preferences={"niche":"Art", "audience":"Beginners"},
                    titles=[], topic="", format="Short", avoid=[], round=0)
        ideas = local_ideas(data)["ideas"]
        self.assertEqual(len(ideas),3)
        data["avoid"] = [idea["title"] for idea in ideas]
        self.assertFalse(any(i["title"] in data["avoid"] for i in local_ideas(data)["ideas"]))
        data["idea"] = dict(ideas[0], format="Short")
        self.assertIn("HOOK",outline(data)["script"])
        self.assertNotIn("SCENE 2",outline(data)["script"])

    def test_comparison(self):
        terms = compare(dict(titles=["Sketch demo"], videos=[
            dict(id="1",title="Drawing sketch sketch"),
            dict(id="2",title="Drawing sketch tutorial")]))
        self.assertEqual(terms, [dict(term="drawing",ids=["1","2"],shared=False),
                                 dict(term="sketch",ids=["1","2"],shared=True)])

    def test_prompts(self):
        self.assertIn("ideas", prompt("ideas"))
        self.assertIn("script", prompt("script"))
        with self.assertRaises(ValueError):
            prompt("unrecognized")

