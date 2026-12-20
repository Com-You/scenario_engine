#!/usr/bin/env python3
"""Unit tests for sg_tool.py (no ast-grep needed. FakeRunner only).

Covers U-01 (hints), U-02 (io), U-03 (resolve_binary) and the
commands/format layer (Tasks 002-004 acceptance).
Run: python tests/test_unit.py
"""
import argparse
import json
import os
import sys
import tempfile
import unittest
import unittest.mock
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import sg_tool as t

# Unit tests are not real usage: never touch the real usage log,
# even if the ambient environment sets SG_TOOL_LOG.
# (UsageLogTest overrides this per-test via patch.dict.)
os.environ["SG_TOOL_LOG"] = "off"


class FakeRunner:
    def __init__(self, matches=None, stderr="", returncode=0,
                 timed_out=False):
        self._m = matches or []
        self._e = stderr
        self._r = returncode
        self._t = timed_out
        self.argv = None

    def stream(self, argv, *, timeout, hard_limit, stdin_text=None):
        self.argv = list(argv)
        return t.RunResult(matches=list(self._m), stderr=self._e,
                           returncode=self._r, timed_out=self._t)

    def capture(self, argv, *, timeout):
        self.argv = list(argv)
        return ("(sexp-stub)", "", 0)


BIN = t.BinaryInfo("ast-grep", "0.51.0", False)
MATCH = {"file": "a.py",
         "range": {"start": {"line": 1, "col": 0}, "end": {"line": 3, "col": 1}},
         "text": "def f():\n  pass"}


def ns(**kw):
    d = dict(max_results=20, timeout=30.0, output="text",
             no_unescape=True, debug=False)
    d.update(kw)
    return argparse.Namespace(**d)


class HintsTest(unittest.TestCase):  # U-01
    def test_regex_quantified_any(self):
        self.assertEqual(t.detect_regex_like("foo.*"), [".*"])

    def test_regex_metavar_removed(self):
        self.assertEqual(t.detect_regex_like("def $F($$$A): $$$BODY"), [])

    def test_regex_import_star_skipped(self):
        self.assertEqual(t.detect_regex_like("import a.b.*"), [])

    def test_incomplete_py_block(self):
        self.assertEqual(
            t.incomplete_pattern("python", "def $F($$$A):"),
            "py-block-without-body")

    def test_complete_ok(self):
        self.assertIsNone(
            t.incomplete_pattern("python", "def $F($$$A): $$$BODY"))

    def test_unbalanced(self):
        self.assertEqual(t.incomplete_pattern("python", "foo($A"), "unbalanced")

    def test_stopby(self):
        self.assertEqual(
            t.relational_missing_stopby("rule:\n  has:\n    pattern: x"),
            ["has"])
        self.assertEqual(
            t.relational_missing_stopby(
                "rule:\n  has:\n    pattern: x\n    stopBy: end"), [])

    def test_colon(self):
        self.assertTrue(t.yaml_colon_in_plain_pattern("pattern: foo: bar"))
        self.assertFalse(
            t.yaml_colon_in_plain_pattern("pattern: |\n  foo: bar"))

    def test_extract_indent_kept(self):
        self.assertEqual(
            t.extract_yaml_patterns(
                "rule:\n  has:\n    pattern: |\n      await $X\n      foo($Y)"),
            ["await $X\nfoo($Y)"])


class IoTest(unittest.TestCase):  # U-02
    def test_confine_ok(self):
        root = Path(".").resolve()
        self.assertEqual(t.confine_path("docs/spec", root).name, "spec")

    def test_confine_outside(self):
        with self.assertRaises(t.PathOutsideRootError):
            t.confine_path("../outside", Path(".").resolve())

    def test_confine_exit_code(self):
        try:
            t.confine_path("../outside", Path(".").resolve())
        except t.SGError as e:
            self.assertEqual(e.exit_code, 2)
            self.assertEqual(e.code, "E_PATH_OUTSIDE_ROOT")

    def test_rule_id(self):
        y, changed = t.ensure_rule_id("language: python\nrule:\n  kind: foo\n")
        self.assertTrue(changed and y.startswith("id: sg-adhoc"))

    def test_rule_id_comment_sep(self):
        y, changed = t.ensure_rule_id("# c\n---\nlanguage: python\n")
        self.assertTrue(changed and "id: sg-adhoc" in y)

    def test_unescape_yaml(self):
        u, ch = t.unescape_yaml_if_needed("id: a\\nlanguage: python")
        self.assertTrue(ch and "\n" in u)

    def test_unescape_quotes(self):
        u, ch = t.unescape_outside_quotes("a\\nb")
        self.assertTrue(ch and u == "a\nb")

    def test_cmd_safe(self):
        self.assertTrue(t.is_cmd_safe("abc"))
        self.assertFalse(t.is_cmd_safe('a"b'))

    def test_normalize(self):
        self.assertEqual(t.normalize_newlines("a\r\nb\rc"), "a\nb\nc")

    def test_no_shell(self):
        src = Path(t.__file__).read_text(encoding="utf-8")
        self.assertNotIn("shell=True", src)


class ResolveBinaryTest(unittest.TestCase):  # U-03
    def test_not_found(self):
        with self.assertRaises(t.BinaryNotFound):
            t.resolve_binary(env={}, which=lambda n: None,
                             probe=lambda p: "")

    def test_explicit(self):
        info = t.resolve_binary(env={"SG_TOOL_BIN": "x"},
                                which=lambda n: None,
                                probe=lambda p: "ast-grep 0.51.0")
        self.assertEqual((info.path, info.version, info.is_shim),
                         ("x", "0.51.0", False))

    def test_shim(self):
        info = t.resolve_binary(
            env={}, which=lambda n: "sg.cmd" if n == "sg" else None,
            probe=lambda p: "ast-grep 0.51.0")
        self.assertTrue(info.is_shim)


class CommandsTest(unittest.TestCase):  # Tasks 003-004
    def test_constants_match_spec(self):
        # spec acceptance 2 (G2 caps): L2 2000 chars / 4500 per run /
        # 20 shown / 50 summary / 1000 hard limit / 40 AST lines.
        import sg_tool as t2
        skill_text = Path(t2.__file__).parent.parent.joinpath(
            "SKILL.md").read_text(encoding="utf-8")
        # Spec G2: L2 SKILL.md body <= 2000 chars (excluding L1 YAML frontmatter)
        body = skill_text.split("---", 2)[-1] if skill_text.startswith("---") else skill_text
        self.assertLessEqual(len(body), 2000)
        self.assertEqual(
            (t2.MAX_TOTAL_CHARS, t2.DUMP_MAX_CHARS, t2.MAX_RESULTS,
             t2.SUMMARY_THRESHOLD, t2.HARD_SCAN_LIMIT,
             t2.TEST_EXPLAIN_MAX_LINES),
            (4500, 4500, 20, 50, 1000, 40))

    def test_zero_hint_order_search(self):
        # spec acceptance 4: H-INCOMPLETE -> H-REGEX -> H-SYNTAX.
        text, _, _ = t.cmd_search(
            ns(lang="python", pattern="def foo.*:",
               pattern_file=None, path="."),
            FakeRunner([]), BIN)
        i_inc = text.index("incomplete (py-block-without-body)")
        i_re = text.index("regex-like")
        i_tip = text.index("Tip:")
        self.assertTrue(i_inc < i_re < i_tip)

    def test_zero_hint_order_rule(self):
        # spec acceptance 4: rule/test carry H-STOPBY as well.
        text, _, _ = t.cmd_rule(
            ns(yaml="id: x\nlanguage: python\nrule:\n  has:\n"
                    "    pattern: foo.*",
               yaml_file=None, path="."),
            FakeRunner([]), BIN)
        i_stop = text.index("stopBy")
        i_re = text.index("regex-like")
        i_tip = text.index("Tip:")
        self.assertTrue(i_stop < i_re < i_tip)

    def test_error_codes_wired(self):
        # spec acceptance 5: every E_* code is reachable.
        cases = []
        def expect(code, fn):
            try:
                fn()
            except t.SGError as e:
                cases.append(e.code == code)
                return
            cases.append(False)
        expect("E_INPUT", lambda: t._resolve_text(
            inline=None, file=None, unescape=lambda s: (s, False),
            what="x"))
        expect("E_PATH_NOT_FOUND", lambda: t.cmd_search(
            ns(lang="python", pattern="x", pattern_file=None,
               path="no-such-dir-zzz"),
            FakeRunner([]), BIN))
        expect("E_PATH_OUTSIDE_ROOT", lambda: t.cmd_search(
            ns(lang="python", pattern="x", pattern_file=None,
               path="../outside"),
            FakeRunner([]), BIN))
        expect("E_YAML", lambda: t.cmd_rule(
            ns(yaml="id: x", yaml_file=None, path="."),
            FakeRunner([], stderr="Cannot parse rule"), BIN))
        expect("E_LANG", lambda: t.cmd_search(
            ns(lang="powershell", pattern="x", pattern_file=None, path="."),
            FakeRunner([]), BIN))
        expect("E_ENGINE", lambda: t.cmd_rule(
            ns(yaml="id: x", yaml_file=None, path="."),
            FakeRunner([], stderr="error: boom"), BIN))
        expect("E_TIMEOUT", lambda: t.cmd_search(
            ns(lang="python", pattern="x", pattern_file=None, path="."),
            FakeRunner(timed_out=True), BIN))
        self.assertTrue(all(cases), cases)
        # E_BIN_NOT_FOUND / E_BIN_SHIM surface via EnvError codes.
        self.assertEqual(t.EnvError("x").code, "E_BIN_NOT_FOUND")
        self.assertEqual(t.EnvError("x", code="E_BIN_SHIM").code,
                         "E_BIN_SHIM")
        self.assertEqual(t.TimeoutError_("x").code, "E_TIMEOUT")

    def test_shim_unsafe_rejected(self):
        # dump code has no file fallback under a shim: unsafe text -> raise.
        shim = t.BinaryInfo("sg.cmd", "0.51.0", True)
        with self.assertRaises(t.SGError) as c2:
            t.cmd_dump(ns(lang="python", code='a"b', code_file=None,
                          format="sexp"),
                       FakeRunner([]), shim)
        self.assertEqual(c2.exception.code, "E_BIN_SHIM")
        # search --path: an existing but shim-unsafe path -> raise.
        with tempfile.TemporaryDirectory() as d:
            target = Path(d, "sub&dir")
            target.mkdir()
            old = os.getcwd()
            os.chdir(d)
            try:
                with self.assertRaises(t.SGError) as c:
                    t.cmd_search(ns(lang="python", pattern="x",
                                     pattern_file=None, path="sub&dir"),
                                 FakeRunner([]), shim)
            finally:
                os.chdir(old)
            self.assertEqual(c.exception.code, "E_BIN_SHIM")

    def test_outside_root_via_command(self):
        with self.assertRaises(t.SGError) as c:
            t.cmd_search(ns(lang="python", pattern="x", pattern_file=None,
                             path="../outside"),
                         FakeRunner([]), BIN)
        self.assertEqual(c.exception.code, "E_PATH_OUTSIDE_ROOT")

    def test_lang_ja_switch(self):
        os.environ["SG_TOOL_LANG"] = "ja"
        try:
            self.assertIn("正規表現", t.msg("H-REGEX", tokens=".*"))
        finally:
            os.environ.pop("SG_TOOL_LANG", None)

    def test_json_envelope_codes(self):
        import io
        real = t._get_binary
        t._get_binary = lambda: BIN
        try:
            for argv, code, want in (
                (["search", "-l", "powershell", "-p", "x"], 2, "E_LANG"),
                (["search", "-l", "python", "-p", "x",
                  "--path", "no-such-dir-zzz"], 2, "E_PATH_NOT_FOUND"),
            ):
                buf = io.StringIO()
                old = sys.stdout
                sys.stdout = buf
                try:
                    got = t.main(argv + ["--output", "json"])
                finally:
                    sys.stdout = old
                j = json.loads(buf.getvalue())
                self.assertEqual((got, j["status"], j["code"]),
                                 (code, "error", want))
        finally:
            t._get_binary = real
    def test_search_hits(self):
        text, code, _ = t.cmd_search(
            ns(lang="python", pattern="def $F(): $$$B",
               pattern_file=None, path="."),
            FakeRunner([MATCH]), BIN)
        self.assertEqual(code, 0)
        self.assertIn("a.py:1-3", text)

    def test_search_zero_incomplete(self):
        text, code, _ = t.cmd_search(
            ns(lang="python", pattern="def $F($$$A):", pattern_file=None,
               path="."),
            FakeRunner([]), BIN)
        self.assertEqual(code, 0)
        self.assertIn("py-block-without-body", text)

    def test_search_zero_regex(self):
        text, code, _ = t.cmd_search(
            ns(lang="python", pattern="foo.*", pattern_file=None, path="."),
            FakeRunner([]), BIN)
        self.assertIn("regex-like token(s): .*", text)
        self.assertIn("Tip:", text)

    def test_search_missing_path(self):
        with self.assertRaises(t.SGError) as c:
            t.cmd_search(ns(lang="python", pattern="x", pattern_file=None,
                             path="no-such-dir-zzz"),
                         FakeRunner([]), BIN)
        self.assertEqual(c.exception.code, "E_PATH_NOT_FOUND")

    def test_rule_e_yaml(self):
        with self.assertRaises(t.SGError) as c:
            t.cmd_rule(ns(yaml="id: x\nlanguage: python", yaml_file=None,
                          path="."),
                       FakeRunner([], stderr="Cannot parse rule\nline1"), BIN)
        self.assertEqual(c.exception.code, "E_YAML")

    def test_rule_e_engine(self):
        with self.assertRaises(t.SGError) as c:
            t.cmd_rule(ns(yaml="id: x\nlanguage: python", yaml_file=None,
                          path="."),
                       FakeRunner([], stderr="error: boom"), BIN)
        self.assertEqual(c.exception.code, "E_ENGINE")

    def test_test_pass(self):
        text, code, _ = t.cmd_test(
            ns(yaml="id: x\nlanguage: python\nrule:\n  kind: foo",
               yaml_file=None, code="x", code_file=None),
            FakeRunner([MATCH]), BIN)
        self.assertEqual((text, code), ("Test Passed!", 0))

    def test_test_fail(self):
        text, code, _ = t.cmd_test(
            ns(yaml="id: x\nlanguage: python\nrule:\n  kind: foo",
               yaml_file=None, code="x", code_file=None),
            FakeRunner([]), BIN)
        self.assertEqual(code, 1)
        self.assertTrue(text.startswith("Test Failed"))

    def test_test_e_yaml_not_failed(self):
        with self.assertRaises(t.SGError) as c:
            t.cmd_test(ns(yaml="id: x\nlanguage: python", yaml_file=None,
                          code="x", code_file=None),
                       FakeRunner([], stderr="Cannot parse rule"), BIN)
        self.assertEqual(c.exception.code, "E_YAML")

    def test_gate_skipped(self):
        with tempfile.TemporaryDirectory() as d:
            old = os.getcwd()
            os.chdir(d)
            try:
                text, code, _ = t.cmd_gate(
                    ns(paths=[], config=None, fail_on="error"),
                    FakeRunner([]), BIN)
            finally:
                os.chdir(old)
        self.assertEqual(code, 0)
        self.assertIn("skipped", text)

    def test_gate_fail_order(self):
        gm = [
            {"file": "b.py",
             "range": {"start": {"line": 2}, "end": {"line": 2}},
             "severity": "warning", "ruleId": "r2", "message": "m2"},
            {"file": "a.py",
             "range": {"start": {"line": 1}, "end": {"line": 1}},
             "severity": "error", "ruleId": "r1", "message": "m1"},
        ]
        with tempfile.TemporaryDirectory() as d:
            Path(d, "sgconfig.yml").write_text("rules: []\n")
            old = os.getcwd()
            os.chdir(d)
            try:
                text, code, _ = t.cmd_gate(
                    ns(paths=["."], config=None, fail_on="error"),
                    FakeRunner(gm), BIN)
                text2, code2, _ = t.cmd_gate(
                    ns(paths=["."], config=None, fail_on="error"),
                    FakeRunner([]), BIN)
            finally:
                os.chdir(old)
        self.assertEqual(code, 1)
        self.assertLess(text.index("a.py:1"), text.index("b.py:2"))
        self.assertTrue(text.startswith("Gate FAILED"))
        self.assertEqual(code2, 0)

    def test_search_json(self):
        text, code, _ = t.cmd_search(
            ns(lang="python", pattern="def $F(): $$$B", pattern_file=None,
               path=".", output="json"),
            FakeRunner([]), BIN)
        j = json.loads(text)
        self.assertEqual((j["status"], j["total"]), ("no_match", 0))

    def test_e_lang(self):
        with self.assertRaises(t.SGError) as c:
            t.cmd_search(ns(lang="powershell", pattern="x", pattern_file=None,
                             path="."),
                         FakeRunner([]), BIN)
        self.assertEqual(c.exception.code, "E_LANG")


class UsageLogTest(unittest.TestCase):
    def _read_lines(self, path):
        with open(path, encoding="utf-8") as f:
            return [json.loads(line) for line in f if line.strip()]

    def test_default_path_is_user_local(self):
        env = {k: v for k, v in os.environ.items() if k != "SG_TOOL_LOG"}
        with unittest.mock.patch.dict(os.environ, env, clear=True):
            p = t._usage_log_path()
        self.assertIsNotNone(p)
        self.assertEqual(p.name, "usage.jsonl")
        self.assertNotIn("library", str(p))

    def test_disabled(self):
        for val in ("off", "0", "no", "", "false", "disable", "disabled"):
            with unittest.mock.patch.dict(os.environ, {"SG_TOOL_LOG": val}):
                self.assertIsNone(t._usage_log_path(), val)

    def test_explicit_path(self):
        with unittest.mock.patch.dict(os.environ, {"SG_TOOL_LOG": "X:\\u.jsonl"}):
            self.assertEqual(str(t._usage_log_path()), "X:\\u.jsonl")

    def test_log_written_on_success(self):
        with tempfile.TemporaryDirectory() as d:
            log = str(Path(d, "usage.jsonl"))
            with unittest.mock.patch.dict(
                    os.environ,
                    {"SG_TOOL_LOG": log, "SG_TOOL_BIN": "ast-grep"}), \
                    unittest.mock.patch.object(
                        t, "_get_binary",
                        return_value=t.BinaryInfo(
                            "ast-grep", "0.51.0", False)):
                text, code, info = t.run_command(
                    ns(subcommand="search", lang="python",
                       pattern="def $F(): $$$B", pattern_file=None, path="."),
                    runner=FakeRunner([MATCH]))
            rows = self._read_lines(log)
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["subcommand"], "search")
            self.assertEqual(rows[0]["lang"], "python")
            self.assertEqual(rows[0]["exit"], 0)
            self.assertEqual(rows[0]["hits"], 1)
            self.assertFalse(rows[0]["truncated"])

    def test_log_records_error_code(self):
        with tempfile.TemporaryDirectory() as d:
            log = str(Path(d, "usage.jsonl"))
            with unittest.mock.patch.dict(os.environ, {"SG_TOOL_LOG": log}):
                buf = __import__("io").StringIO()
                old = sys.stdout
                sys.stdout = buf
                try:
                    code = t.main(["search", "-l", "powershell", "-p", "x"])
                finally:
                    sys.stdout = old
            self.assertEqual(code, 2)
            rows = self._read_lines(log)
            self.assertEqual(rows[0]["error"], "E_LANG")
            self.assertEqual(rows[0]["exit"], 2)

    def test_no_content_leak(self):
        with tempfile.TemporaryDirectory() as d:
            log = str(Path(d, "usage.jsonl"))
            secret = "def $F($$$A): $$$BODY"
            with unittest.mock.patch.dict(
                    os.environ,
                    {"SG_TOOL_LOG": log, "SG_TOOL_BIN": "ast-grep"}), \
                    unittest.mock.patch.object(
                        t, "_get_binary",
                        return_value=t.BinaryInfo(
                            "ast-grep", "0.51.0", False)):
                t.run_command(
                    ns(subcommand="search", lang="python", pattern=secret,
                       pattern_file=None, path="."),
                    runner=FakeRunner([]))
            raw = Path(log).read_text(encoding="utf-8")
            self.assertNotIn(secret, raw)
            self.assertNotIn("$$$BODY", raw)

    def test_unwritable_log_does_not_break(self):
        with tempfile.TemporaryDirectory() as d:
            with unittest.mock.patch.dict(
                    os.environ,
                    {"SG_TOOL_LOG": str(Path(d)),
                     "SG_TOOL_BIN": "ast-grep"}), \
                    unittest.mock.patch.object(
                        t, "_get_binary",
                        return_value=t.BinaryInfo(
                            "ast-grep", "0.51.0", False)):
                text, code, info = t.run_command(
                    ns(subcommand="search", lang="python",
                       pattern="def $F(): $$$B", pattern_file=None, path="."),
                    runner=FakeRunner([MATCH]))
            self.assertEqual(code, 0)
            self.assertIn("match(es)", text)


if __name__ == "__main__":
    unittest.main(verbosity=1)
