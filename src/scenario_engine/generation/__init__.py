"""オフライン生成パイプライン。

公開API:
    GenerationError: 生成パイプラインの検証例外。
    GenLine / CastMember / AxisInfo / GenerationPack / GenerationRequest /
    GenerationResult / PackEffectTable: 生成用のデータ型。
    load_pack / load_effect_table: 外部 JSON の検証付き読込。
    GeneratorError / GeneratorTimeoutError / Generator / run_cli /
    build_child_env / write_work_config / OpenCodeCLIGenerator /
    OpenAICompatibleGenerator / extract_text_events: 生成境界（LLM 実行）。
    GenerationSettings / GenerationReport / GenerationPipeline / LogWriter /
    PromptTooLongError: パイプライン実行・設定・集計・ログ。
    TemplateGenerator / enumerate_requests / build_prompt / extract_raw_result /
    to_candidate / normalize_lines: 生成パイプラインの構成要素。
    SemanticChecker / OpenCodeCLISemanticChecker / ApprovalSink: 意味チェックと
    承認先の契約・実装。
    ApprovalStore / load_approved_candidates: 承認ストア（正本）と承認済み
    chunk の読込。
"""

from scenario_engine.generation.approval import ApprovalStore, load_approved_candidates
from scenario_engine.generation.llm_cli import (
    Generator,
    GeneratorError,
    GeneratorTimeoutError,
    OpenAICompatibleGenerator,
    OpenCodeCLIGenerator,
    build_child_env,
    extract_text_events,
    run_cli,
    write_work_config,
)
from scenario_engine.generation.models import (
    AxisInfo,
    CastMember,
    GenerationError,
    GenerationPack,
    GenerationRequest,
    GenerationResult,
    GenLine,
    PackEffectTable,
    load_effect_table,
    load_pack,
)
from scenario_engine.generation.pipeline import (
    ApprovalSink,
    GenerationPipeline,
    GenerationReport,
    GenerationSettings,
    LogWriter,
    OpenCodeCLISemanticChecker,
    PromptTooLongError,
    SemanticChecker,
    TemplateGenerator,
    build_prompt,
    enumerate_requests,
    extract_raw_result,
    normalize_lines,
    to_candidate,
)

__all__ = [
    "ApprovalSink",
    "ApprovalStore",
    "AxisInfo",
    "CastMember",
    "GenerationError",
    "GenerationPack",
    "GenerationPipeline",
    "GenerationReport",
    "GenerationRequest",
    "GenerationResult",
    "GenerationSettings",
    "GenLine",
    "Generator",
    "GeneratorError",
    "GeneratorTimeoutError",
    "LogWriter",
    "OpenAICompatibleGenerator",
    "OpenCodeCLIGenerator",
    "OpenCodeCLISemanticChecker",
    "PackEffectTable",
    "PromptTooLongError",
    "SemanticChecker",
    "TemplateGenerator",
    "build_child_env",
    "build_prompt",
    "enumerate_requests",
    "extract_raw_result",
    "extract_text_events",
    "load_approved_candidates",
    "load_effect_table",
    "load_pack",
    "normalize_lines",
    "run_cli",
    "to_candidate",
    "write_work_config",
]
