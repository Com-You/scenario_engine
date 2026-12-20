# A05-DebugCors.ps1 - debug settings and CORS wildcard detection (A05)
# Rule: PowerShell 5.1 / UTF-8 BOM

function Invoke-A05DebugCorsCheck {
    param([psobject]$Result)
    $debugPat = 'DEBUG\s*=\s*True|app\.debug\s*=\s*true|NODE_ENV\s*=\s*[''"]?development|FLASK_DEBUG\s*=\s*1|DEBUG\s*:\s*true|gin\.SetMode\(gin\.DebugMode\)|#if\s+DEBUG|<compilation[^>]*debug\s*=\s*["'']true["'']|ASPNETCORE_ENVIRONMENT.*Development|app\.UseDeveloperExceptionPage\(\)'
    Search-SecurityPattern -Pattern $debugPat -Id "A05-debug-enabled" -Severity "警告" -DetailPrefix "debug enabled" -Result $Result
    $corsPat = 'Access-Control-Allow-Origin.*\*|cors\(\{\s*origin:\s*[''"]?\*'
    Search-SecurityPattern -Pattern $corsPat -Id "A05-cors-wildcard" -Severity "警告" -DetailPrefix "CORS wildcard" -Result $Result
}
