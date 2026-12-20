# Go (go.mod)
if (Test-Path "go.mod") {
    if (Test-CommandExists "go") {
        Invoke-Step "go vet" { go vet ./... }
        Invoke-Step "go test" { go test ./... }
    } else {
        Invoke-Skipped "Go 一式" "go が PATH にない"
    }
}
