# Python (pyproject.toml / requirements.txt / setup.py)
if ((Test-Path "pyproject.toml") -or (Test-Path "requirements.txt") -or (Test-Path "setup.py")) {
    if (Get-Command Invoke-PythonVerification -ErrorAction SilentlyContinue) {
        Invoke-PythonVerification
    } else {
        # フォールバック (古い verify.ps1 ホスト向け)
        $hasRuff = if (Get-Command Test-CommandExists -ErrorAction SilentlyContinue) { Test-CommandExists "ruff" } else { $null -ne (Get-Command ruff -ErrorAction SilentlyContinue) }
        if ($hasRuff) {
            Invoke-Step "ruff check" { ruff check . }
            Invoke-Step "ruff format --check" { ruff format --check . }
        } else {
            Invoke-Skipped "ruff check" "ruff が PATH にない"
            Invoke-Skipped "ruff format --check" "ruff が PATH にない"
        }
        $hasPytest = if (Get-Command Test-CommandExists -ErrorAction SilentlyContinue) { Test-CommandExists "pytest" } else { $null -ne (Get-Command pytest -ErrorAction SilentlyContinue) }
        if ($hasPytest) {
            Invoke-Step "pytest" { pytest -q }
        } else {
            Invoke-Skipped "pytest" "pytest が PATH にない"
        }
    }
}
