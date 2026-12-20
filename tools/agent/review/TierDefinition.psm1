# TierDefinition.psm1 - ASCII only for PS5.1 compat

function Get-TierDefinition {
    $def = @{}
    
    $def.tiers = @{}
    $def.tiers["T1"] = @{ name = "Tier1: Confirmed detection"; severity_map = @{ "Critical" = "Immediate exploit"; "Warning" = "Config issue"; "Proposal" = "Improvement" } }
    $def.tiers["T2"] = @{ name = "Tier2: Candidate filtering" }
    $def.tiers["T3"] = @{ name = "Tier3: LLM only" }
    
    $def.owasp_items = @{}
    
    $a01 = @{ title = "Broken Access Control"; tier = "T2" }
    $a01.patterns = @(@{ id = "A01-auth-missing"; description = "Missing auth decorator"; frameworks = @("flask","django","express","gin","aspnetcore"); detection = "RouteScanner" })
    $def.owasp_items["A01"] = $a01
    
    $a02 = @{ title = "Cryptographic Failures"; tier = "T1" }
    $a02.patterns = @(
        @{ id = "A02-secret"; description = "Hardcoded secret"; detection = "scan-secrets" }
        @{ id = "A02-weak-hash"; description = "Weak hash"; detection = "review-security" }
    )
    $def.owasp_items["A02"] = $a02
    
    $a03 = @{ title = "Injection"; tier = "T2" }
    $a03.patterns = @(@{ id = "A03-sql-injection"; description = "SQL concat"; detection = "review-security" })
    $def.owasp_items["A03"] = $a03
    
    $a04 = @{ title = "Insecure Design"; tier = "T3" }
    $a04.patterns = @()
    $def.owasp_items["A04"] = $a04
    
    $a05 = @{ title = "Security Misconfig"; tier = "T1" }
    $a05.patterns = @(
        @{ id = "A05-debug-enabled"; description = "Debug mode in prod"; detection = "review-security" }
        @{ id = "A05-cors-wildcard"; description = "CORS wildcard"; detection = "review-security" }
    )
    $def.owasp_items["A05"] = $a05
    
    $a06 = @{ title = "Vulnerable Components"; tier = "T1" }
    $a06.patterns = @(
        @{ id = "A06-npm-audit"; description = "npm audit High/Critical"; detection = "npm audit" }
        @{ id = "A06-pip-audit"; description = "pip-audit High/Critical"; detection = "pip-audit" }
        @{ id = "A06-govulncheck"; description = "govulncheck"; detection = "govulncheck" }
        @{ id = "A06-dotnet-vuln"; description = "dotnet list package --vulnerable"; detection = "dotnet" }
    )
    $def.owasp_items["A06"] = $a06
    
    $a07 = @{ title = "Auth Failures"; tier = "T3" }
    $a07.patterns = @()
    $def.owasp_items["A07"] = $a07
    
    $a08 = @{ title = "Integrity Failures"; tier = "T3" }
    $a08.patterns = @()
    $def.owasp_items["A08"] = $a08
    
    $a09 = @{ title = "Logging Failures"; tier = "T2/T3" }
    $a09.patterns = @(@{ id = "A09-sensitive-log"; description = "Sensitive data in logs"; detection = "review-security" })
    $def.owasp_items["A09"] = $a09
    
    $a10 = @{ title = "SSRF"; tier = "T3" }
    $a10.patterns = @()
    $def.owasp_items["A10"] = $a10
    
    $def.language_coverage = @{}
    $def.language_coverage["python"] = @{ T1 = @("A02","A05","A06"); T2 = @("A01","A03","A09"); T3 = @("A04","A07","A08","A10") }
    $def.language_coverage["javascript"] = @{ T1 = @("A02","A05","A06"); T2 = @("A01","A03","A09"); T3 = @("A04","A07","A08","A10") }
    $def.language_coverage["go"] = @{ T1 = @("A02","A05","A06"); T2 = @("A01","A03","A09"); T3 = @("A04","A07","A08","A10") }
    $def.language_coverage["dotnet"] = @{ T1 = @("A02","A05","A06"); T2 = @("A01","A03","A09"); T3 = @("A04","A07","A08","A10") }
    
    $def.tool_tier1_mapping = @{}
    $def.tool_tier1_mapping["scan-secrets"] = @("A02-secret")
    $def.tool_tier1_mapping["review-security"] = @("A02-weak-hash","A05-debug-enabled","A05-cors-wildcard","A06-npm-audit","A06-pip-audit","A06-govulncheck","A06-dotnet-vuln")
    $def.tool_tier1_mapping["review-backend"] = @("BACKEND-migration-irreversible","BACKEND-env-default-secret","BACKEND-destructive-rm","BACKEND-destructive-dropdb")
    
    $def.backend_patterns = @{}
    $def.backend_patterns["migration_irreversible"] = @{ id = "BACKEND-migration-irreversible"; description = "DROP TABLE/COLUMN without down/downgrade"; tier = "T1"; severity = "警告"; detection = "review-backend"; patterns_regex = @{ python = "DROP\s+(TABLE|COLUMN)"; javascript = "DROP\s+(TABLE|COLUMN)"; go = "DROP\s+(TABLE|COLUMN)"; dotnet = "DROP\s+(TABLE|COLUMN)" }; regex = "DROP\s+(TABLE|COLUMN)" }
    $def.backend_patterns["env_default_secret"] = @{ id = "BACKEND-env-default-secret"; description = "env default with secret (python/javascript wired; go/dotnet stubs not wired — Getenv has no default arg)"; tier = "T1"; severity = "重大"; detection = "review-backend"; patterns_regex = @{ python = "os\.environ\.get\s*\(\s*[`"']([^`"']+)[`"']\s*,\s*[`"']([^`"']+)[`"']\s*\)"; javascript = "process\.env\.(\w+)\s*\|\|\s*[`"']([^`"']+)[`"']"; go = "os\.Getenv"; dotnet = "Environment\.GetEnvironmentVariable" }; regex = "os\.environ\.get|process\.env" }
    $def.backend_patterns["destructive_rm"] = @{ id = "BACKEND-destructive-rm"; description = "rm -rf in scripts/CI"; tier = "T1"; severity = "警告"; detection = "review-backend"; patterns_regex = "rm\s+-rf"; regex = "rm\s+-rf" }
    $def.backend_patterns["drop_database"] = @{ id = "BACKEND-destructive-dropdb"; description = "DROP DATABASE"; tier = "T1"; severity = "重大"; detection = "review-backend"; patterns_regex = "DROP\s+DATABASE"; regex = "DROP\s+DATABASE" }
    
    $def.proofread_patterns = @{}
    $def.proofread_patterns["duplicate_char"] = @{ id = "proofread-duplicate-char"; description = "重複字"; regex = "毎々|毎毎|物物|年年|人人|日日|事事|時時|来来"; category = "A" }
    $def.proofread_patterns["half_width_date"] = @{ id = "proofread-half-width-date"; description = "半角数字＋年月"; regex = "[0-9]年|[0-9]月"; category = "A" }
    $simpRe = $null
    $ppCandidates = @(
        (Join-Path $PSScriptRoot "..\content\ProofreadPatterns.psm1"),
        (Join-Path (Split-Path -Parent $PSScriptRoot) "ProofreadPatterns.psm1"),
        (Join-Path $PSScriptRoot "..\ProofreadPatterns.psm1")
    )
    foreach ($pp in $ppCandidates) {
        if (Test-Path -LiteralPath $pp) {
            Import-Module $pp -Force
            $simpRe = (Get-SimplifiedCharPattern).Re
            break
        }
    }
    if (-not $simpRe) { throw "ProofreadPatterns.psm1 not found (simplified_char single source, Task 032)" }
    $def.proofread_patterns["simplified_char"] = @{ id = "proofread-simplified-char"; description = "簡体字混入"; regex = $simpRe; category = "A" }
    $def.proofread_patterns["similar_char"] = @{ id = "proofread-similar-char"; description = "同音・字形類似"; regex = "錫びた|錆びた|涌き|湧き"; category = "A/B" }
    $def.proofread_patterns["invisible_char"] = @{ id = "proofread-invisible-char"; description = "不可視文字"; regex = "[\u200B-\u200D\uFEFF\u2060\u00AD]"; category = "A" }
    
    return $def
}

function Get-TierForItem { param([string]$ItemId); $def = Get-TierDefinition; if ($def.owasp_items.ContainsKey($ItemId)) { return $def.owasp_items[$ItemId].tier }; return $null }
function Get-PatternsForItem { param([string]$ItemId); $def = Get-TierDefinition; if ($def.owasp_items.ContainsKey($ItemId)) { return $def.owasp_items[$ItemId].patterns }; return @() }
function Get-LanguagesForTier { param([string]$Tier, [string]$ItemId); $def = Get-TierDefinition; foreach ($lang in $def.language_coverage.Keys) { if ($def.language_coverage[$lang][$Tier] -contains $ItemId) { return $true } }; return $false }
function Get-ToolsForTier1Item { param([string]$ItemId); $def = Get-TierDefinition; $tools = @(); foreach ($tool in $def.tool_tier1_mapping.Keys) { if ($def.tool_tier1_mapping[$tool] -contains $ItemId) { $tools += $tool } }; return $tools }
function Get-ProofreadPatterns { $def = Get-TierDefinition; return $def.proofread_patterns }
function Get-ProofreadPattern { param([string]$Key); $def = Get-TierDefinition; if ($def.proofread_patterns.ContainsKey($Key)) { return $def.proofread_patterns[$Key] }; return $null }
function Get-BackendPatterns { $def = Get-TierDefinition; return $def.backend_patterns }
function Get-BackendPattern { param([string]$Key); $def = Get-TierDefinition; if ($def.backend_patterns.ContainsKey($Key)) { return $def.backend_patterns[$Key] }; return $null }

Export-ModuleMember -Function Get-TierDefinition, Get-TierForItem, Get-PatternsForItem, Get-LanguagesForTier, Get-ToolsForTier1Item, Get-ProofreadPatterns, Get-ProofreadPattern, Get-BackendPatterns, Get-BackendPattern