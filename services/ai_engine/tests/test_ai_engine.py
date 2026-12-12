"""
Automated unit test suite for AGIX Python AI Engine (services/ai_engine).
Run with: python -m unittest discover -s services/ai_engine/tests -v
"""

import base64
import io
import unittest
from PIL import Image, ImageDraw

from services.ai_engine.color_quantizer import (
    hex_to_rgb,
    rgb_to_hex,
    rgb_to_hsl,
    hsl_to_rgb,
    rgb_to_oklch,
    compute_apca_contrast,
    compute_wcag_contrast,
    generate_color_harmonies,
)
from services.ai_engine.vision_pipeline import VisionPipeline
from services.ai_engine.dna_extractor import extract_visual_dna
from services.ai_engine.coherence_analyzer import audit_brand_coherence
from services.ai_engine.typographic_intelligence import TypographicIntelligence
from services.ai_engine.evaluation_benchmark import PaletteAccessibilityBenchmark
from services.ai_engine.logo_geometry import LogoGeometryEngine
from services.ai_engine.brand_coherence import BrandToneAuditor
from services.ai_engine.chatbot_agent import (
    StudioReActAgent,
    SlidingWindowMemory,
    build_cot_prompt,
)


def _make_png_data_uri(bg_rgb, accent_rgb, pattern_lines: bool = False) -> str:
    img = Image.new("RGB", (64, 64), bg_rgb)
    draw = ImageDraw.Draw(img)
    draw.rectangle([16, 16, 48, 48], fill=accent_rgb)
    if pattern_lines:
        for i in range(0, 64, 4):
            draw.line([(i, 0), (i, 63)], fill=accent_rgb, width=1)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"


class TestColorQuantizer(unittest.TestCase):
    def test_hex_rgb_roundtrip(self):
        self.assertEqual(hex_to_rgb("#191918"), (25, 25, 24))
        self.assertEqual(hex_to_rgb("#FFF"), (255, 255, 255))
        self.assertEqual(rgb_to_hex(25, 25, 24), "#191918")
        with self.assertRaises(ValueError):
            hex_to_rgb("#ZZZZZZ")

    def test_hsl_roundtrip(self):
        h, s, l = rgb_to_hsl(114, 125, 141)
        r, g, b = hsl_to_rgb(h, s, l)
        self.assertAlmostEqual(r, 114, delta=2)
        self.assertAlmostEqual(g, 125, delta=2)
        self.assertAlmostEqual(b, 141, delta=2)

    def test_oklch_range(self):
        ok_l, ok_c, ok_h = rgb_to_oklch(139, 92, 246)
        self.assertTrue(0.0 <= ok_l <= 1.0)
        self.assertTrue(0.0 <= ok_c <= 0.4)
        self.assertTrue(0.0 <= ok_h < 360.0)

    def test_harmonies_counts(self):
        self.assertEqual(len(generate_color_harmonies("#727D8D", "Complementary")), 2)
        self.assertEqual(len(generate_color_harmonies("#727D8D", "Analogous")), 3)
        self.assertEqual(len(generate_color_harmonies("#727D8D", "Triadic")), 3)
        self.assertEqual(len(generate_color_harmonies("#727D8D", "Tetradic")), 4)

    def test_apca_w3_polarity_and_reference(self):
        # Official APCA-W3 0.0.98G-4g values:
        # Black on white -> ~ +106.0; White on black -> ~ -107.9
        lc_bow = compute_apca_contrast("#000000", "#FFFFFF")
        lc_wob = compute_apca_contrast("#FFFFFF", "#000000")
        lc_same = compute_apca_contrast("#777777", "#777777")
        self.assertAlmostEqual(lc_bow, 106.0, delta=0.5)
        self.assertAlmostEqual(lc_wob, -107.9, delta=0.5)
        self.assertEqual(lc_same, 0.0)
        self.assertEqual(compute_wcag_contrast("#000000", "#FFFFFF"), 21.0)


class TestVisionPipeline(unittest.TestCase):
    def test_kmeans_separates_distinct_clusters(self):
        pixels = ([(250, 10, 10)] * 20) + ([(10, 10, 250)] * 10)
        pipeline = VisionPipeline()
        clusters = pipeline.quantize_palette_kmeans(pixels, k=2)
        self.assertEqual(len(clusters), 2)
        self.assertAlmostEqual(sum(c["percentage"] for c in clusters), 100.0, delta=0.5)


class TestVisualDNAExtractor(unittest.TestCase):
    def test_uses_saved_colors(self):
        report = extract_visual_dna(
            project_id="p1",
            brand_name="TestBrand",
            reference_images=[],
            saved_colors=["#112233", "#445566", "#778899"],
        )
        self.assertEqual(report.color_dna.dominant_hex, "#112233")
        self.assertEqual(report.color_dna.secondary_hex, "#445566")
        self.assertEqual(report.observed_metrics["palette_source"], "saved_colors")

    def test_extracts_unique_archetype_from_distinct_images(self):
        warm_editorial_uri = _make_png_data_uri((245, 236, 224), (210, 105, 65), pattern_lines=False)
        brutalist_mono_uri = _make_png_data_uri((18, 18, 18), (248, 248, 248), pattern_lines=True)

        r1 = extract_visual_dna("p1", "Velora", [warm_editorial_uri], preferred_fonts=["Instrument Serif", "Satoshi"])
        r2 = extract_visual_dna("p2", "Monolith", [brutalist_mono_uri], preferred_fonts=["Space Mono", "General Sans"])

        self.assertEqual(r1.observed_metrics["images_decoded"], 1)
        self.assertEqual(r2.observed_metrics["images_decoded"], 1)
        self.assertEqual(r1.observed_metrics["palette_source"], "pixel_kmeans")
        self.assertNotEqual(r1.visual_archetype, r2.visual_archetype)
        self.assertNotEqual(r1.color_dna.dominant_hex, r2.color_dna.dominant_hex)


class TestCoherenceAnalyzer(unittest.TestCase):
    def test_detects_same_headline_body_font_conflict(self):
        res = audit_brand_coherence("Brand", ["#191918", "#FFFFFF"], "Satoshi", "Satoshi")
        self.assertTrue(any("identical typeface" in c for c in res.identified_conflicts))

    def test_matches_documented_four_metric_weights(self):
        img_uri = _make_png_data_uri((25, 25, 24), (247, 247, 244))
        res = audit_brand_coherence(
            brand_name="Orblinn",
            palette_hexes=["#191918", "#D6C7B0", "#F7F7F4"],
            headline_font="Editorial Serif",
            body_font="Satoshi",
            target_personality="Architectural Minimalist",
            reference_images=[img_uri],
            brand_copy="Restraint, monolith proportion, limestone silence, spatial negative space.",
        )
        expected = int(round(
            (res.color_consistency_score * 0.30)
            + (res.typography_consistency_score * 0.25)
            + (res.imagery_consistency_score * 0.25)
            + (res.personality_alignment_score * 0.20)
        ))
        self.assertEqual(res.overall_score, expected)
        self.assertEqual([c.weight for c in res.criteria_breakdown], [30, 25, 25, 20])
        self.assertGreater(len(res.ranked_suggestions), 0)


class TestAdditionalPythonModules(unittest.TestCase):
    def test_typographic_intelligence(self):
        engine = TypographicIntelligence()
        pairing = engine.score_font_pairing("Satoshi", "Editorial Serif")
        self.assertGreater(pairing["composite_score"], 70.0)
        scale = engine.generate_modular_scale(scale_name="Major Third")
        self.assertGreaterEqual(len(scale), 7)

    def test_accessibility_benchmark(self):
        bench = PaletteAccessibilityBenchmark(["#191918", "#FFFFFF", "#727D8D"])
        report = bench.run_full_audit()
        self.assertEqual(report["total_swatches"], 3)
        self.assertIn("protanopia", report["cvd_previews"])

    def test_logo_geometry_and_tone_auditor(self):
        geo = LogoGeometryEngine()
        metrics = geo.calculate_bounding_metrics(161.8, 100.0)
        self.assertTrue(metrics["is_golden_rectangle"])

        auditor = BrandToneAuditor()
        audit = auditor.score_archetype_alignment(
            "Restraint, monolith proportion, limestone silence, spatial void.",
            "Architectural Minimalist",
        )
        self.assertGreaterEqual(audit["alignment_score"], 70.0)

    def test_react_chatbot_agent_and_window_memory(self):
        prompt = build_cot_prompt("Suggest palette contrast for minimalist brand")
        self.assertIn("Let's think step by step.", prompt)

        mem = SlidingWindowMemory(k=2)
        for i in range(4):
            mem.add_exchange(f"Q{i}", f"A{i}")
        self.assertEqual(len(mem.messages()), 4)
        self.assertEqual(mem.messages()[0]["content"], "Q2")

        agent = StudioReActAgent(k=5)
        res = agent.run(
            "Generate a visual poster and check palette contrast",
            context={"brand_name": "ORBLINN", "palette": ["#191918", "#CC5C33", "#F7F7F4"]},
        )
        self.assertGreaterEqual(len(res.steps), 2)
        self.assertIn("visual_prompt", [s.action for s in res.steps])
        self.assertIn("apca_contrast", [s.action for s in res.steps])


if __name__ == "__main__":
    unittest.main()
