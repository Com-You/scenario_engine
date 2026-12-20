<#
.SYNOPSIS
  test-judge.ps1 - run-alloy.ps1 の判定関数 (Test-AlloyReceipt/Read-AlloyReceipt/
  Get-AlloyExpectation) と終了コード写像規則の単体テスト。
.DESCRIPTION
  run-alloy.ps1 をドットソースして実行する (本体は実行されない)。
  全 PASS で exit 0、1 件でも FAIL で exit 1。PS5.1 対応。UTF-8 BOM。
#>
$ErrorActionPreference = 'Continue'
$fail = 0

function Assert-Eq($name, $got, $want) {
    if ("$got" -ceq "$want") { "PASS: $name" }
    else { $script:fail++; "FAIL: $name (got=[$got] want=[$want])" }
}

function Assert-Throws($name, $pattern, [scriptblock]$sb) {
    try { & $sb | Out-Null; $script:fail++; "FAIL: $name (no throw)" }
    catch {
        if ("$($_)" -match $pattern) { "PASS: $name" }
        else { $script:fail++; "FAIL: $name (wrong error: $($_))" }
    }
}

$here = Split-Path -Parent $MyInvocation.MyCommand.Definition
$libRoot = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $here))
. (Join-Path $libRoot 'harness/alloy/run-alloy.ps1')
$rfx = Join-Path $here 'fixtures/receipts'

$sat = (Get-Content -LiteralPath (Join-Path $rfx 'sat.json') -Raw | ConvertFrom-Json).commands.cyclic
$unsat = (Get-Content -LiteralPath (Join-Path $rfx 'unsat.json') -Raw | ConvertFrom-Json).commands.Invariant
$mal = (Get-Content -LiteralPath (Join-Path $rfx 'malformed.json') -Raw | ConvertFrom-Json).commands.X

# --- Test-AlloyReceipt ---
Assert-Eq 'R1 sat->SAT' (Test-AlloyReceipt -Cmd $sat) 'SAT'
Assert-Eq 'R2 unsat->UNSAT' (Test-AlloyReceipt -Cmd $unsat) 'UNSAT'
Assert-Throws 'R3 malformed->UNDECIDABLE' 'JUDGE-UNDECIDABLE' { Test-AlloyReceipt -Cmd $mal }
Assert-Throws 'R4 null->UNEXPECTED' 'JUDGE-UNEXPECTED' { Test-AlloyReceipt -Cmd $null }
Assert-Throws 'R5 corrupt-file->UNDECIDABLE' 'JUDGE-UNDECIDABLE' { Read-AlloyReceipt -Path (Join-Path $rfx 'corrupt.json') }

# --- Get-AlloyExpectation ---
Assert-Eq 'E1 override' (Get-AlloyExpectation -ExpectOverride 'SAT' -SourceText '' -Label 'x' -Kind '') 'SAT'
Assert-Throws 'E2 bad-override->NOEXPECT' 'JUDGE-NOEXPECT' { Get-AlloyExpectation -ExpectOverride 'BOGUS' -SourceText '' -Label 'x' -Kind '' }
Assert-Eq 'E3 named-expect1' (Get-AlloyExpectation -SourceText "check Foo { some A } for 3 expect 1" -Label 'Foo' -Kind 'check') 'SAT'
Assert-Eq 'E4 named-noexpect-run' (Get-AlloyExpectation -SourceText "run Bar for 3" -Label 'Bar' -Kind 'run') 'SAT'
Assert-Eq 'E5 auto-run1-expect0' (Get-AlloyExpectation -SourceText "run {} for 3 expect 0" -Label 'run$1' -Kind 'run') 'UNSAT'
Assert-Throws 'E6 unknown-kind->NOEXPECT' 'JUDGE-NOEXPECT' { Get-AlloyExpectation -SourceText "run Bar for 3" -Label 'Nope' -Kind '' }

# --- receipt 不在の分類 (#3=2/#4=3/#6=2) ---
Assert-Eq 'S1 syntax->2' (Test-AlloyMissingReceipt -Output 'syntax error at line 2' -Exit 1) 2
Assert-Eq 'S2 quiet-zero->2' (Test-AlloyMissingReceipt -Output '' -Exit 0) 2
Assert-Eq 'S3 quiet-nonzero->3' (Test-AlloyMissingReceipt -Output '' -Exit 1) 3
Assert-Eq 'S4 crash->3' (Test-AlloyMissingReceipt -Output 'Error: A fatal exception has occurred' -Exit 1) 3
Assert-Eq 'S7 scope->2' (Test-AlloyMissingReceipt -Output 'You must specify a scope for sig State' -Exit 1) 2

# --- argv 文字列化 (空白・引用符のクォート) ---
Assert-Eq 'S5 quote-spaces' (ConvertTo-ArgString @('a', 'b c', 'd"e')) 'a "b c" "d\"e"'
Assert-Eq 'S6 empty' (ConvertTo-ArgString @()) ''

# --- 写像規則 (本番 Get-AlloyExitCode を直接行使。#8/#9/#7) ---
Assert-Eq 'M1 match+0->0' (Get-AlloyExitCode -Actual 'SAT' -Expected 'SAT' -AlloyExit 0) 0
Assert-Eq 'M2 match+0->0' (Get-AlloyExitCode -Actual 'UNSAT' -Expected 'UNSAT' -AlloyExit 0) 0
Assert-Eq 'M3 mismatch->1' (Get-AlloyExitCode -Actual 'SAT' -Expected 'UNSAT' -AlloyExit 0) 1
Assert-Eq 'M4 match+nonzero->5' (Get-AlloyExitCode -Actual 'SAT' -Expected 'SAT' -AlloyExit 1) 5
Assert-Eq 'M5 mismatch+nonzero->1' (Get-AlloyExitCode -Actual 'UNSAT' -Expected 'SAT' -AlloyExit 1) 1

# --- 資源枯渇シグネチャ (本番関数を直接行使) ---
Assert-Eq 'G1 oom->true' (Test-AlloyResourceExhausted -Output 'Exception in thread "main" java.lang.OutOfMemoryError: Java heap space') $true
Assert-Eq 'G2 stack->true' (Test-AlloyResourceExhausted -Output 'java.lang.StackOverflowError') $true
Assert-Eq 'G3 gc->true' (Test-AlloyResourceExhausted -Output 'java.lang.OutOfMemoryError: GC overhead limit exceeded') $true
Assert-Eq 'G4 normal->false' (Test-AlloyResourceExhausted -Output '00. check Invariant 0 UNSAT') $false
Assert-Eq 'G5 killed-only->false' (Test-AlloyResourceExhausted -Output 'sig Killed {}') $false

# --- エントリ抜き出し (本番 Select-AlloyExitCode を直接行使。#10 の exit 4 写像を含む) ---
Assert-Eq 'X1 ints->last' (Select-AlloyExitCode -Captured @('model: x', 0)) 0
Assert-Eq 'X2 empty->4' (Select-AlloyExitCode -Captured @()) 4
Assert-Eq 'X3 strings-only->4' (Select-AlloyExitCode -Captured @('a', 'b')) 4

"failures: $fail"
exit $fail
