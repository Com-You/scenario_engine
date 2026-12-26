"""役ごとのLLMが演じて物語を作り、分類済みの候補集にする層（オフライン専用）。"""

from scenario_engine.roleplay.library import (
    build_library,
    candidates_from_run,
    fill_slot,
    fits_act,
    fits_any_topic,
    odd_reply,
)
from scenario_engine.roleplay.llm import ChatModel, ModelError, OpenAICompatibleModel, load_models
from scenario_engine.roleplay.pack import Pack, PackError, load_pack, parse_pack
from scenario_engine.roleplay.simulate import Move, RoleActor, run_once
from scenario_engine.roleplay.state import RelationState

__all__ = [
    "ChatModel",
    "ModelError",
    "Move",
    "OpenAICompatibleModel",
    "Pack",
    "PackError",
    "RelationState",
    "RoleActor",
    "build_library",
    "candidates_from_run",
    "fill_slot",
    "fits_act",
    "fits_any_topic",
    "load_models",
    "load_pack",
    "odd_reply",
    "parse_pack",
    "run_once",
]
