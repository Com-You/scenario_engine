#!/usr/bin/env python3
"""E2E tests for sg_tool.py (requires a real ast-grep binary).

Skipped when ast-grep is not installed. Records the binary version,
install route and shell in the task memo when run for real
(Task 005 acceptance: Windows real-device verification).
Run: python tests/test_e2e.py
"""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TOOL = str(Path(__file__).resolve().parent.parent / "scripts" / "sg_tool.py")
FIX = Path(__file__).resolve().parent / "fixtures"

HAS_AST_GREP = any(shutil.which(n) for n in
                   ("ast-grep.exe", "ast-grep", "sg.exe", "sg"))


def run_tool(*argv: str, cwd: str | None = None) -> tuple[str, str, int]:
    p = subprocess.run(
        [sys.executable, TOOL, *argv],
        stdin=subprocess.DEVNULL, capture_output=True, cwd=cwd,
        text=True, encoding="utf-8", errors="replace", timeout=120)
    return p.stdout, p.stderr, p.returncode


@unittest.skipUnless(HAS_AST_GREP, "ast-grep not installed")
class E2ETest(unittest.TestCase):
    def test_search(self):
        out, _, code = run_tool("search", "-l", "python",
                                "-p", "def $F($$$A): $$$BODY",
                                "--path", str(FIX), cwd=str(FIX))
        self.assertEqual(code, 0)
        self.assertIn("sample.py", out)

    def test_rule(self):
        out, _, code = run_tool(
            "rule", "--yaml-file", str(FIX / "rules" / "sample.yml"),
            "--path", str(FIX), cwd=str(FIX))
        self.assertEqual(code, 0)
        self.assertIn("sample.py", out)

    def test_dump(self):
        out, _, code = run_tool(
            "dump", "-l", "python", "--code-file", str(FIX / "sample.py"))
        self.assertEqual(code, 0)
        self.assertTrue(out.strip())

    def test_test_command(self):
        out, _, code = run_tool(
            "test", "--yaml-file", str(FIX / "rules" / "sample.yml"),
            "--code-file", str(FIX / "sample.py"))
        self.assertEqual(code, 0)
        self.assertIn("Test Passed!", out)

    def test_gate(self):
        out, _, code = run_tool("gate", "sample.py", cwd=str(FIX))
        self.assertIn(code, (0, 1))
        self.assertTrue(out.startswith("Gate "))

    def test_dump_stdin_ascii(self):
        # Stdin input test (--code-file -)
        p = subprocess.run(
            [sys.executable, TOOL, "dump", "-l", "python", "--code-file", "-"],
            input="def foo():\n    pass\n", capture_output=True,
            text=True, encoding="utf-8", errors="replace", timeout=60)
        self.assertEqual(p.returncode, 0)
        self.assertIn("function_definition", p.stdout)

    def test_windows_powershell_w06_constraint(self):
        # W-06: PowerShell 5.1 default pipe converts non-ASCII to '?'
        # Verify that piping Japanese through default PS5.1 pipe exhibits '?' replacement,
        # confirming why file input is enforced as the primary standard.
        if sys.platform != "win32" or not shutil.which("powershell.exe"):
            self.skipTest("Windows powershell.exe not available")
        ps_cmd = f"& {{ 'def テスト(): pass' | python '{TOOL}' dump -l python --code-file - }}"
        p = subprocess.run(
            ["powershell.exe", "-NoProfile", "-Command", ps_cmd],
            capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60)
        # Default PS pipe turns 'テスト' into '???' causing parse error
        combined = p.stdout + p.stderr
        self.assertTrue("???" in combined or "\ufffd" in combined or p.returncode != 0)


class NoBinaryTest(unittest.TestCase):
    """Error paths that do not need ast-grep (except binary resolution)."""

    def test_missing_binary_reports_env(self):
        tmp = tempfile.mkdtemp()
        try:
            env = dict(os.environ)
            env["PATH"] = tmp
            env.pop("SG_TOOL_BIN", None)
            p = subprocess.run(
                [sys.executable, TOOL, "search", "-l", "python",
                 "-p", "def $F(): $$$B", "--path", "."],
                stdin=subprocess.DEVNULL, capture_output=True, env=env,
                text=True, encoding="utf-8", errors="replace", timeout=60)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
        self.assertEqual(p.returncode, 3)
        self.assertIn("ast-grep not found", p.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=1)
