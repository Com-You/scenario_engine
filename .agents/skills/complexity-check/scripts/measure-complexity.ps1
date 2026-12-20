<#
.SYNOPSIS
  measure-complexity.ps1 - 設定駆動の複雑度チェック（advisory / gate）
.DESCRIPTION
  既存 linter をアダプタ経由で実行し、複雑度を共通スキーマへ正規化する。
  既定は advisory（exit 0）。-Gate または設定 mode:"gate" で合否を exit code に反映する。
  ツールが無い言語は SKIP し、PowerShell は同梱ヒューリスティックで近似する。
  実行本体は lib/Runner.psm1（CLI とテストの共通入口）。このスクリプトは配線のみ。
.PARAMETER Init
  references/complexity-config.example.json を docs/complexity-config.json へコピーする（既存は上書きしない）。
.PARAMETER Path
  対象（ファイル/ディレクトリ）。-Root 配下のみ。既定は '.'。
.PARAMETER Root
  読み書きの封じ込めルート。既定はカレントディレクトリ。
.PARAMETER Config
  設定ファイル（-Root 相対）。既定は docs/complexity-config.json。無ければ組み込み既定。
.PARAMETER Baseline
  ベースライン（-Root 相対）。未指定なら設定の baseline を使う。
.PARAMETER ChangedOnly
  git 差分＋未追跡のみを対象にする（非 git は exit 2）。
.PARAMETER BaseRef
  差分の基準。既定は HEAD。オプション注入は拒否される。
.PARAMETER Gate
  合否を exit code に反映する（設定 mode:"gate" を上書き）。
.PARAMETER NoBaseline
  ベースラインを使わず絶対閾値で判定する。
.PARAMETER AllowNoTools
  gate で exact の used が 0 件でも成功にする（明示オプトイン）。
.PARAMETER UpdateBaseline
  現在の findings でベースラインを更新して終了する。
.PARAMETER Format
  md（既定）または json。
.PARAMETER NoTimestamp
  レポートの generatedAt を省略する（決定的出力）。
.PARAMETER OutFile
  レポートを -Root 内のファイルにも書き出す。
.EXAMPLE
  powershell -File scripts/measure-complexity.ps1 -Root .
.EXAMPLE
  powershell -File scripts/measure-complexity.ps1 -Root . -UpdateBaseline
.EXAMPLE
  powershell -File scripts/measure-complexity.ps1 -Root . -ChangedOnly -BaseRef origin/main -Gate
#>
[CmdletBinding()]
param(
    [switch]$Init,
    [string[]]$Path = @('.'),
    [string]$Root = '.',
    [string]$Config = 'docs/complexity-config.json',
    [string]$Baseline = '',
    [switch]$ChangedOnly,
    [string]$BaseRef = 'HEAD',
    [switch]$Gate,
    [switch]$NoBaseline,
    [switch]$AllowNoTools,
    [switch]$UpdateBaseline,
    [ValidateSet('md', 'json')][string]$Format = 'md',
    [switch]$NoTimestamp,
    [string]$OutFile = ''
)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }

Import-Module (Join-Path $PSScriptRoot 'lib/Runner.psm1') -Force

try {
    if ($Init) {
        $initialized = Initialize-ComplexityConfig -Root $Root -ConfigPath $Config
        if ($initialized.Created) { Write-Host ("[ok] created {0}" -f $initialized.Path) }
        else { Write-Host ("[info] config already exists (not overwritten): {0}" -f $initialized.Path) }
        exit 0
    }

    $check = Invoke-ComplexityCheck -Root $Root -Path $Path -ConfigPath $Config -BaselinePath $Baseline `
        -ChangedOnly:$ChangedOnly -BaseRef $BaseRef -Gate:$Gate -NoBaseline:$NoBaseline `
        -AllowNoTools:$AllowNoTools -UpdateBaseline:$UpdateBaseline -Format $Format `
        -NoTimestamp:$NoTimestamp -OutFile $OutFile
    Write-Output $check.Text
    exit $check.ExitCode
} catch {
    $exception = $_.Exception
    $code = ''
    if ($null -ne $exception.Data -and $exception.Data.Contains('Code')) { $code = [string]$exception.Data['Code'] }
    if (-not [string]::IsNullOrWhiteSpace($code)) {
        Write-Host ("[NG] {0}: {1}" -f $code, $exception.Message) -ForegroundColor Red
    } else {
        Write-Host ("[NG] {0}" -f $exception.Message) -ForegroundColor Red
    }
    exit 2
}
