"""
AGIX Visual DNA Extractor Engine.
Decodes reference images, extracts dominant palettes via K-Means clustering, measures
luminance/edge/chroma telemetry, and synthesizes a grounded Visual DNA report.
"""

import base64
import io
import math
import os
import urllib.request
from typing import List, Dict, Any, Optional, Tuple
from pydantic import BaseModel, Field

from PIL import Image, ImageStat

from .color_quantizer import (
    validate_hex,
    hex_to_rgb,
    rgb_to_hex,
    rgb_to_hsl,
    rgb_to_oklch,
    compute_apca_contrast,
)
from .vision_pipeline import VisionPipeline


class ColorDNA(BaseModel):
    dominant_hex: str
    secondary_hex: str
    accent_hex: str
    temperature: str
    contrast_ratio: float
    gamut_coverage: str
    extracted_palette: List[Dict[str, Any]]
    is_observed: bool = True


class TypographyDNA(BaseModel):
    headline_classification: str
    body_classification: str
    contrast_weight: str
    expressiveness: str
    detected_styles: List[str]


class ShapeDNA(BaseModel):
    geometry: str
    corner_radius_scale: str
    visual_density: str
    stroke_prominence: str


class VisualDNAReport(BaseModel):
    project_id: str
    brand_name: str
    visual_archetype: str
    color_dna: ColorDNA
    typography_dna: TypographyDNA
    shape_dna: ShapeDNA
    composition_style: str
    mood_keywords: List[str]
    coherence_index: float
    confidence_score: float
    observed_metrics: Dict[str, Any] = Field(default_factory=dict)
    ai_interpretations: Dict[str, Any] = Field(default_factory=dict)
    design_recommendation: str


def _load_image_from_source(source: str) -> Optional[Image.Image]:
    """Decode an image from a local file path, base64 data URI, or HTTP(S) URL."""
    if not source or not isinstance(source, str):
        return None
    src = source.strip()
    try:
        if src.startswith("data:image/"):
            _, b64_part = src.split(",", 1)
            raw_bytes = base64.b64decode(b64_part)
            return Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        if src.startswith(("http://", "https://")):
            req = urllib.request.Request(src, headers={"User-Agent": "AGIX-Vision/2.0"})
            with urllib.request.urlopen(req, timeout=2.5) as resp:
                raw_bytes = resp.read(5 * 1024 * 1024)
            return Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        if os.path.isfile(src):
            return Image.open(src).convert("RGB")
    except Exception:
        return None
    return None


def _compute_image_telemetry(images: List[Image.Image]) -> Dict[str, Any]:
    """Extract measurable pixel statistics, gradient density, and samples across images."""
    sampled_pixels: List[Tuple[int, int, int]] = []
    luminances: List[float] = []
    chromas: List[float] = []
    edge_scores: List[float] = []
    aspect_ratios: List[float] = []

    for img in images:
        w, h = img.size
        if h > 0:
            aspect_ratios.append(round(w / h, 2))

        thumb = img.copy()
        thumb.thumbnail((96, 96))
        tw, th = thumb.size
        pixels = list(
            thumb.get_flattened_data()
            if hasattr(thumb, "get_flattened_data")
            else thumb.getdata()
        )

        # Subsample every pixel from thumbnail (max ~9k pixels/image)
        sampled_pixels.extend(pixels)

        # Luminance & Chroma distribution
        for r, g, b in pixels[::2]:
            ok_l, ok_c, _ = rgb_to_oklch(r, g, b)
            luminances.append(ok_l)
            chromas.append(ok_c)

        # Edge / Visual density via simple 1px horizontal/vertical gradient
        gray = thumb.convert("L")
        g_px = list(
            gray.get_flattened_data()
            if hasattr(gray, "get_flattened_data")
            else gray.getdata()
        )
        if tw > 1 and th > 1:
            diffs = 0.0
            comparisons = 0
            for y in range(th - 1):
                row = y * tw
                for x in range(tw - 1):
                    idx = row + x
                    dx = abs(g_px[idx + 1] - g_px[idx])
                    dy = abs(g_px[idx + tw] - g_px[idx])
                    diffs += dx + dy
                    comparisons += 2
            edge_scores.append((diffs / max(1, comparisons)) / 255.0)

    if not luminances:
        return {
            "images_decoded": 0,
            "sampled_pixels": [],
            "mean_luminance": 0.5,
            "luminance_std": 0.15,
            "mean_chroma": 0.05,
            "edge_density": 0.08,
            "aspect_ratios": [],
        }

    mean_l = sum(luminances) / len(luminances)
    var_l = sum((v - mean_l) ** 2 for v in luminances) / len(luminances)
    std_l = math.sqrt(var_l)
    mean_c = sum(chromas) / len(chromas)
    edge_density = sum(edge_scores) / max(1, len(edge_scores))

    return {
        "images_decoded": len(images),
        "sampled_pixels": sampled_pixels,
        "mean_luminance": round(mean_l, 3),
        "luminance_std": round(std_l, 3),
        "mean_chroma": round(mean_c, 3),
        "edge_density": round(edge_density, 4),
        "aspect_ratios": aspect_ratios,
    }


def _classify_temperature(hex_palette: List[str]) -> str:
    warm_weight = 0.0
    cool_weight = 0.0
    total_chroma = 0.0
    for hx in hex_palette:
        r, g, b = hex_to_rgb(hx)
        _, ok_c, ok_h = rgb_to_oklch(r, g, b)
        total_chroma += ok_c
        if ok_c < 0.03:
            continue
        if (ok_h >= 0 and ok_h <= 105) or ok_h >= 315:
            warm_weight += ok_c
        else:
            cool_weight += ok_c

    avg_chroma = total_chroma / max(1, len(hex_palette))
    if avg_chroma < 0.035:
        return "Monochrome Architectural Neutral"
    if warm_weight > cool_weight * 1.25:
        return "Warm Organic & Editorial"
    if cool_weight > warm_weight * 1.25:
        return "Cool Kinetic & Technical"
    return "Balanced Chromatic High-Contrast"


def _derive_archetype(
    mean_l: float,
    std_l: float,
    mean_c: float,
    edge_density: float,
    temperature: str,
) -> Tuple[str, List[str], str, str]:
    """Derive archetype, mood keywords, geometry, and composition from measured telemetry."""
    if mean_c < 0.035 and std_l >= 0.25:
        return (
            "Radical Monolithic Brutalism",
            ["Unfiltered", "Architectural", "Stark", "High-Contrast", "Precise"],
            "Strict Brutalist (Sharp 0px - 4px)",
            "Monumental grid with stark positive/negative tension",
        )
    if mean_l > 0.65 and mean_c < 0.10 and edge_density < 0.10:
        return (
            "Luminous Quiet Minimalism",
            ["Serene", "Editorial", "Tactile", "Restrained", "Spacious"],
            "Soft Modernist (Curved 16px - 24px)",
            "Generous whitespace with uncrowded typographic pacing",
        )
    if "Warm" in temperature and mean_c >= 0.06:
        return (
            "Warm Tactile Artisanal",
            ["Sensorial", "Botanical", "Warm", "Organic", "Authentic"],
            "Organic Editorial (Soft 12px - 20px)",
            "Editorial asymmetric framing with earthy materiality",
        )
    if mean_l < 0.40 and mean_c >= 0.08:
        return (
            "Cybernetic Kinetic Systems",
            ["Futuristic", "Aerodynamic", "Luminous", "Precision", "Synthesized"],
            "Angular Precision (Crisp 8px - 16px)",
            "Dense telemetry hierarchy against deep obsidian fields",
        )
    return (
        "Contemporary Balanced Studio",
        ["Modern", "Cohesive", "Structured", "Distinctive", "Adaptive"],
        "Swiss Modular (Balanced 12px - 24px)",
        "12-column balanced layout with calibrated contrast anchors",
    )


def extract_visual_dna(
    project_id: str,
    brand_name: str,
    reference_images: List[str],
    saved_colors: Optional[List[str]] = None,
    preferred_fonts: Optional[List[str]] = None,
) -> VisualDNAReport:
    """
    Synthesize Visual DNA across multimodal assets.
    Distinguishes verifiable observed image/token metrics from AI interpretations.
    """
    decoded_images = [
        img for src in (reference_images or []) if (img := _load_image_from_source(src)) is not None
    ]
    telemetry = _compute_image_telemetry(decoded_images)
    vision = VisionPipeline()

    palette_items: List[Dict[str, Any]] = []
    observed_from_images = telemetry["images_decoded"] > 0

    if observed_from_images and telemetry["sampled_pixels"]:
        clusters = vision.quantize_palette_kmeans(telemetry["sampled_pixels"], k=5)
        for cluster in clusters:
            r, g, b = cluster["rgb"]
            ok_l, ok_c, ok_h = rgb_to_oklch(r, g, b)
            palette_items.append({
                "hex": cluster["hex"],
                "percentage": cluster["percentage"],
                "lightness": ok_l,
                "chroma": ok_c,
                "hue": ok_h,
                "source": "image_kmeans",
            })
        colors = [c["hex"] for c in palette_items]
    else:
        valid_saved: List[str] = []
        for raw_hex in (saved_colors or []):
            try:
                valid_saved.append(validate_hex(raw_hex))
            except ValueError:
                continue

        colors = valid_saved if valid_saved else [
            "#191918", "#7C3AED", "#EC4899", "#38BDF8", "#FBFBFA"
        ]
        default_weights = [45.0, 25.0, 15.0, 10.0, 5.0]
        l_vals: List[float] = []
        c_vals: List[float] = []
        for idx, hx in enumerate(colors[:5]):
            r, g, b = hex_to_rgb(hx)
            ok_l, ok_c, ok_h = rgb_to_oklch(r, g, b)
            l_vals.append(ok_l)
            c_vals.append(ok_c)
            palette_items.append({
                "hex": hx,
                "percentage": default_weights[idx] if idx < len(default_weights) else 5.0,
                "lightness": ok_l,
                "chroma": ok_c,
                "hue": ok_h,
                "source": "saved_tokens" if valid_saved else "fallback_baseline",
            })
        mean_l = sum(l_vals) / max(1, len(l_vals))
        telemetry["mean_luminance"] = round(mean_l, 3)
        telemetry["luminance_std"] = round(
            math.sqrt(sum((v - mean_l) ** 2 for v in l_vals) / max(1, len(l_vals))), 3
        )
        telemetry["mean_chroma"] = round(sum(c_vals) / max(1, len(c_vals)), 3)

    primary_color = colors[0]
    secondary_color = colors[1] if len(colors) > 1 else primary_color
    accent_color = colors[2] if len(colors) > 2 else secondary_color

    contrast = abs(compute_apca_contrast(primary_color, "#FFFFFF"))
    temperature = _classify_temperature(colors)
    max_chroma = max((item["chroma"] for item in palette_items), default=0.0)
    gamut = "Display P3 Wide Gamut" if max_chroma > 0.22 else "sRGB Standard Gamut"

    color_dna = ColorDNA(
        dominant_hex=primary_color,
        secondary_hex=secondary_color,
        accent_hex=accent_color,
        temperature=temperature,
        contrast_ratio=contrast,
        gamut_coverage=gamut,
        extracted_palette=palette_items,
        is_observed=observed_from_images or bool(saved_colors),
    )

    fonts = preferred_fonts or ["Satoshi", "Instrument Serif"]
    has_serif = any("serif" in f.lower() or "cinzel" in f.lower() or "garamond" in f.lower() for f in fonts)
    has_mono = any("mono" in f.lower() for f in fonts)
    typography_dna = TypographyDNA(
        headline_classification=(
            "Editorial High-Contrast Serif"
            if has_serif
            else "Technical Monospace System"
            if has_mono
            else "Modern Geometric Grotesque"
        ),
        body_classification="High-Legibility Neo-Grotesque" if not has_mono else "Neutral Technical Sans",
        contrast_weight="High Hierarchical Contrast" if len(set(fonts)) > 1 else "Unified Weight System",
        expressiveness="Editorial & Literary" if has_serif else "Architectural & Contemporary",
        detected_styles=fonts[:4],
    )

    archetype, mood_keywords, geometry, composition = _derive_archetype(
        mean_l=telemetry["mean_luminance"],
        std_l=telemetry["luminance_std"],
        mean_c=telemetry["mean_chroma"],
        edge_density=telemetry["edge_density"],
        temperature=temperature,
    )

    visual_density = (
        "Airy & Uncluttered"
        if telemetry["edge_density"] < 0.08
        else "Balanced Structural Density"
        if telemetry["edge_density"] < 0.16
        else "Rich & High-Detail Texture"
    )
    shape_dna = ShapeDNA(
        geometry=geometry,
        corner_radius_scale="0px - 4px" if "Brutalist" in geometry else "12px - 24px",
        visual_density=visual_density,
        stroke_prominence="Crisp High-Contrast Dividers" if telemetry["luminance_std"] > 0.28 else "Subtle 1px Translucent Borders",
    )

    # Dynamic coherence & evidence confidence calculation
    contrast_health = min(100.0, 55.0 + (contrast * 0.42))
    chroma_spread_bonus = 10.0 if 0.03 <= telemetry["mean_chroma"] <= 0.20 else 4.0
    coherence_index = round(min(98.0, max(52.0, (contrast_health * 0.85) + chroma_spread_bonus)), 1)

    evidence_points = (
        (0.50 if observed_from_images else 0.0)
        + (0.25 if saved_colors else 0.0)
        + (0.15 if preferred_fonts else 0.0)
        + 0.10
    )
    confidence_score = round(min(0.98, evidence_points), 2)

    observed_metrics = {
        "images_requested": len(reference_images or []),
        "images_decoded": telemetry["images_decoded"],
        "mean_luminance": telemetry["mean_luminance"],
        "luminance_std_dev": telemetry["luminance_std"],
        "mean_chroma": telemetry["mean_chroma"],
        "edge_density": telemetry["edge_density"],
        "aspect_ratios": telemetry["aspect_ratios"],
        "palette_source": "pixel_kmeans" if observed_from_images else ("saved_colors" if saved_colors else "default_fallback"),
    }

    ai_interpretations = {
        "archetype": archetype,
        "temperature_narrative": temperature,
        "composition_strategy": composition,
        "mood_keywords": mood_keywords,
    }

    recommendation = (
        f"Anchor {brand_name}'s {archetype.lower()} aesthetic around {primary_color} ({contrast:.1f} Lc vs white) "
        f"with {secondary_color} and {accent_color} accents. Maintain {visual_density.lower()} pacing."
    )

    return VisualDNAReport(
        project_id=project_id,
        brand_name=brand_name,
        visual_archetype=archetype,
        color_dna=color_dna,
        typography_dna=typography_dna,
        shape_dna=shape_dna,
        composition_style=composition,
        mood_keywords=mood_keywords,
        coherence_index=coherence_index,
        confidence_score=confidence_score,
        observed_metrics=observed_metrics,
        ai_interpretations=ai_interpretations,
        design_recommendation=recommendation,
    )
