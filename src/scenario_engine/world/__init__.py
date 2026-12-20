"""世界系シミュレーション（NPC自律行動・記憶分離・パラメータ軸）。

公開API:
    WorldSimulator: 設定から世界を生成し、tickで1時間帯を進める。
    validate_settings / SettingsError: 設定検証（軸は1個以上・追加無制限）。
    part1_preset: 1部（eスポーツ日本一編）のプリセット設定。
"""

from scenario_engine.world.models import (
    AxisDef,
    CharacterDef,
    SettingsError,
)
from scenario_engine.world.presets import part1_preset
from scenario_engine.world.sim import WorldOrchestrator, WorldSimulator

__all__ = [
    "AxisDef",
    "CharacterDef",
    "SettingsError",
    "WorldOrchestrator",
    "WorldSimulator",
    "part1_preset",
]
