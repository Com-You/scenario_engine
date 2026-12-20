# .NET (*.sln / *.csproj, サブフォルダ depth 2 まで)
if ((Get-ChildItem -Recurse -Depth 2 -Filter "*.sln" -ErrorAction SilentlyContinue) -or (Get-ChildItem -Recurse -Depth 2 -Filter "*.csproj" -ErrorAction SilentlyContinue)) {
    if (Test-CommandExists "dotnet") {
        Invoke-Step "dotnet build" { dotnet build --nologo -v q }
        Invoke-Step "dotnet test"  { dotnet test --nologo -v q }
    } else {
        Invoke-Skipped ".NET 一式" "dotnet が PATH にない"
    }
}
