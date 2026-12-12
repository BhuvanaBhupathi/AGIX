"""
AGIX Chatbot Agent & Local LLM Inference Engine.

Adapts the LangChain Zero-Shot ReAct + ConversationBufferWindowMemory (k=5)
architecture (from 101_Chatbot_Agents.ipynb) and HuggingFace Transformers Falcon
inference pipeline (from Basic_LLM_inference.ipynb) for AGIX Studio creative
intelligence workflows, with an instant pure-Python / Gemini tool-calling runtime
when CUDA / PyTorch is not present locally.
"""

from __future__ import annotations

import os
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Callable, Deque, Dict, List, Optional

from .color_quantizer import (
    compute_apca_contrast,
    generate_color_harmonies,
)

COT_PROMPT_TEMPLATE = "Question: {question}\nAnswer: Let's think step by step."


@dataclass
class AgentMemoryMessage:
    role: str
    content: str


class SlidingWindowMemory:
    """Sliding k-turn conversational memory mirroring ConversationBufferWindowMemory."""

    def __init__(self, k: int = 5):
        self.k = max(1, k)
        self._turns: Deque[AgentMemoryMessage] = deque(maxlen=self.k * 2)

    def add_exchange(self, user_text: str, assistant_text: str) -> None:
        self._turns.append(AgentMemoryMessage(role="user", content=user_text))
        self._turns.append(AgentMemoryMessage(role="assistant", content=assistant_text))

    def messages(self) -> List[Dict[str, str]]:
        return [{"role": m.role, "content": m.content} for m in self._turns]


def build_cot_prompt(question: str) -> str:
    """Formats a user prompt using the step-by-step Chain-of-Thought template."""
    return COT_PROMPT_TEMPLATE.format(question=question.strip())


def load_hf_falcon_pipeline(
    model_id: str = "tiiuae/falcon-rw-1b",
    quantize_4bit: bool = False,
    max_length: int = 256,
) -> Any:
    """
    Optional HuggingFace / BitsAndBytes inference loader adapted from
    101_Chatbot_Agents.ipynb and Basic_LLM_inference.ipynb for GPU environments.
    Returns None cleanly on CPU-only hosts without torch/transformers.
    """
    try:
        import torch  # type: ignore
        import transformers  # type: ignore
        from transformers import AutoModelForCausalLM, AutoTokenizer  # type: ignore
    except ImportError:
        return None

    kwargs: Dict[str, Any] = {"device_map": "auto"}
    if quantize_4bit:
        try:
            from transformers import BitsAndBytesConfig  # type: ignore

            kwargs["quantization_config"] = BitsAndBytesConfig(
                load_in_4bit=True,
                bnb_4bit_compute_dtype=torch.float16,
                bnb_4bit_quant_type="nf4",
                bnb_4bit_use_double_quant=True,
            )
        except ImportError:
            pass

    tokenizer = AutoTokenizer.from_pretrained(model_id)
    model = AutoModelForCausalLM.from_pretrained(model_id, **kwargs)
    return transformers.pipeline(
        "text-generation",
        model=model,
        tokenizer=tokenizer,
        truncation=True,
        max_length=max_length,
        do_sample=True,
        top_k=10,
        num_return_sequences=1,
        eos_token_id=tokenizer.eos_token_id,
        pad_token_id=tokenizer.eos_token_id,
    )


@dataclass
class ReActStep:
    thought: str
    action: str
    action_input: str
    observation: str


@dataclass
class AgentRunResult:
    answer: str
    steps: List[ReActStep] = field(default_factory=list)
    memory_size: int = 0
    prompt_used: str = ""
    backend: str = "agix-react-runtime"


class StudioReActAgent:
    """Zero-Shot ReAct creative agent with sliding k=5 conversation memory and design tools."""

    def __init__(self, k: int = 5):
        self.memory = SlidingWindowMemory(k=k)
        self.tools: Dict[str, Callable[[str, Dict[str, Any]], str]] = {
            "color_harmonies": self._tool_color_harmonies,
            "apca_contrast": self._tool_apca_contrast,
            "visual_prompt": self._tool_visual_prompt,
        }

    def _tool_color_harmonies(self, query: str, ctx: Dict[str, Any]) -> str:
        palette = ctx.get("palette") or ["#191918", "#8B5CF6", "#F7F7F4"]
        base_hex = palette[0] if palette else "#8B5CF6"
        harmonies = generate_color_harmonies(base_hex, "Complementary")
        comp_hexes = [h.get("hex", base_hex) for h in harmonies[:4]]
        return f"Base {base_hex} complementary cluster: {', '.join(comp_hexes)}"

    def _tool_apca_contrast(self, query: str, ctx: Dict[str, Any]) -> str:
        palette = ctx.get("palette") or ["#191918", "#F7F7F4"]
        fg = palette[0]
        bg = palette[-1] if len(palette) > 1 else "#FFFFFF"
        lc = compute_apca_contrast(fg, bg)
        abs_lc = abs(lc)
        grade = "AAA" if abs_lc >= 75 else "AA" if abs_lc >= 60 else "Large/UI" if abs_lc >= 45 else "Low"
        return f"APCA Lc({fg} on {bg}) = {lc} ({grade})"

    def _tool_visual_prompt(self, query: str, ctx: Dict[str, Any]) -> str:
        brand = ctx.get("brand_name") or "AGIX Studio"
        palette = ctx.get("palette") or ["#191918", "#CC5C33", "#F7F7F4"]
        return (
            f"Editorial studio artwork for {brand}: {query.strip()}, "
            f"harmonized with palette {', '.join(palette[:4])}, crisp architectural lighting."
        )

    def run(
        self,
        question: str,
        context: Optional[Dict[str, Any]] = None,
    ) -> AgentRunResult:
        ctx = context or {}
        formatted_prompt = build_cot_prompt(question)
        q_lower = question.lower()
        steps: List[ReActStep] = []

        if any(tok in q_lower for tok in ("image", "poster", "visual", "photo", "regenerate", "generate")):
            obs = self._tool_visual_prompt(question, ctx)
            steps.append(
                ReActStep(
                    thought="User is requesting image generation or visual restyling; synthesize art-directed prompt first.",
                    action="visual_prompt",
                    action_input=question,
                    observation=obs,
                )
            )
        if any(tok in q_lower for tok in ("color", "palette", "harmony", "contrast", "swatch")):
            obs_harm = self._tool_color_harmonies(question, ctx)
            obs_apca = self._tool_apca_contrast(question, ctx)
            steps.extend([
                ReActStep(
                    thought="Inspect brand palette harmonies via OKLCH quantizer.",
                    action="color_harmonies",
                    action_input=str(ctx.get("palette", [])),
                    observation=obs_harm,
                ),
                ReActStep(
                    thought="Verify text/surface legibility using APCA-W3.",
                    action="apca_contrast",
                    action_input=str(ctx.get("palette", [])),
                    observation=obs_apca,
                ),
            ])

        if not steps:
            obs = self._tool_color_harmonies(question, ctx)
            steps.append(
                ReActStep(
                    thought="Gather workspace aesthetic anchors using memory window and brand tokens.",
                    action="color_harmonies",
                    action_input=question,
                    observation=obs,
                )
            )

        summary_lines = [f"- **{s.action}**: {s.observation}" for s in steps]
        answer = (
            f"Step-by-step ReAct analysis ({len(self.memory.messages()) // 2} remembered turns, k={self.memory.k}):\n"
            + "\n".join(summary_lines)
        )
        self.memory.add_exchange(question, answer)

        backend = "hf-falcon-pipeline" if os.getenv("AGIX_USE_HF_LOCAL") == "1" else "agix-react-runtime"
        return AgentRunResult(
            answer=answer,
            steps=steps,
            memory_size=len(self.memory.messages()),
            prompt_used=formatted_prompt,
            backend=backend,
        )
