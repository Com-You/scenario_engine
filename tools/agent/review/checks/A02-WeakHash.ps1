# A02-WeakHash.ps1 - weak hash detection (A02)
# Rule: PowerShell 5.1 / UTF-8 BOM

function Invoke-A02WeakHashCheck {
    param([psobject]$Result)
    # Alternation list avoids nested quote hell that pwsh parses differently from Windows PowerShell 5.1
    $parts = @(
        'hashlib\.(md5|sha1)',
        'crypto\.createHash\(\s*["'']?(md5|sha1)',
        'crypto/md5',
        'crypto/sha1',
        'MD5\.Create',
        'SHA1\.Create',
        'System\.Security\.Cryptography\.(MD5|SHA1)',
        '\bMD5\s*\(',
        '\bSHA1\s*\(',
        'MessageDigest\.getInstance\(\s*"(MD5|SHA1)"'
    )
    $pattern = $parts -join '|'
    Search-SecurityPattern -Pattern $pattern -Id "A02-weak-hash" -Severity "重大" -DetailPrefix "weak hash" -Result $Result
}
