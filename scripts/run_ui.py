"""検証プロトタイプUIの起動スクリプト。

使い方: python scripts/run_ui.py [--port 8765]
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scenario_engine.server import main

if __name__ == "__main__":
    main()
