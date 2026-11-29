param(
    [string]$KeyFile = 'C:\tmp\gsn-openai-api-key.dpapi',
    [string]$AudioFile = 'C:\tmp\gsn-nigerian-english-acceptance.m4a',
    [string]$DatabaseFile = 'C:\tmp\gsn-ai-live-acceptance.db',
    [string]$ResultFile = 'C:\tmp\gsn-ai-live-acceptance.json',
    [decimal]$BudgetUsd = 1.00
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $KeyFile)) {
    throw "Encrypted API key file not found: $KeyFile"
}
if (-not (Test-Path -LiteralPath $AudioFile)) {
    throw "Voice acceptance file not found: $AudioFile"
}
if (Test-Path -LiteralPath $DatabaseFile) {
    throw "Refusing to reuse acceptance database: $DatabaseFile"
}

$encrypted = (Get-Content -LiteralPath $KeyFile -Raw).Trim()
$secure = $encrypted | ConvertTo-SecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)

try {
    $env:GMFN_AI_OPENAI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    $previousErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    python tools/run_ai_live_acceptance.py `
        --audio $AudioFile `
        --database $DatabaseFile `
        --result $ResultFile `
        --budget-usd $BudgetUsd
    $exitCode = $LASTEXITCODE
    $ErrorActionPreference = $previousErrorActionPreference
    if ($exitCode -ne 0) {
        exit $exitCode
    }
}
finally {
    Remove-Item Env:GMFN_AI_OPENAI_API_KEY -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
}
