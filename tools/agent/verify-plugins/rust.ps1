# verify-plugins サンプル。新言語・ツールの追加はこのフォルダに .ps1 を置くだけ。
# 利用可能なヘルパー: Invoke-Step, Invoke-Skipped, Test-CommandExists (verify.ps1 で定義済み)。
# 例: Rust プロジェクト (Cargo.toml) の検証
if (Test-Path -LiteralPath "Cargo.toml") {
    if (Test-CommandExists "cargo") {
        Invoke-Step "cargo fmt --check" { cargo fmt -- --check }
        Invoke-Step "cargo clippy" { cargo clippy -- -D warnings }
        Invoke-Step "cargo test" { cargo test }
    } else {
        Invoke-Skipped "Rust (cargo)" "cargo が PATH にない"
    }
}
