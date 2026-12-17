Set-StrictMode -Version Latest

$script:AcceptanceContainer = 'gsn-local-acceptance-postgres'
$script:AcceptanceVolume = 'gsn-local-acceptance-pgdata'
$script:AcceptanceDatabase = 'gsn_local_acceptance'
$script:AcceptanceDatabasePort = 50567
$script:AcceptanceBackendPort = 8012
$script:AcceptanceFrontendPort = 5173
$script:AcceptanceBaseline = '2face105eaae2134c7863b662809e095eb664526'

function Get-AcceptanceRepoRoot {
    return (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
}

function Get-AcceptanceStateRoot {
    $root = Join-Path $env:LOCALAPPDATA 'GSN\local-acceptance'
    New-Item -ItemType Directory -Force -Path $root | Out-Null
    New-Item -ItemType Directory -Force -Path (Join-Path $root 'logs') | Out-Null
    return $root
}

function Get-AcceptanceStatePath {
    return (Join-Path (Get-AcceptanceStateRoot) 'state.json')
}

function Read-AcceptanceState {
    $path = Get-AcceptanceStatePath
    if (-not (Test-Path -LiteralPath $path)) {
        return $null
    }
    return (Get-Content -LiteralPath $path -Raw | ConvertFrom-Json)
}

function Write-AcceptanceState {
    param([Parameter(Mandatory)]$State)
    $path = Get-AcceptanceStatePath
    $State | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath $path -Encoding UTF8
}

function New-AcceptanceSecret {
    return ([guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'))
}

function Get-AcceptanceLanAddress {
    $route = @(Get-NetRoute -AddressFamily IPv4 -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue |
        Where-Object { $_.NextHop -and $_.State -eq 'Alive' } |
        Sort-Object RouteMetric |
        Select-Object -First 1)

    if ($route.Count -gt 0) {
        $preferred = @(Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $route[0].InterfaceIndex -ErrorAction SilentlyContinue |
            Where-Object { $_.IPAddress -notmatch '^127\.' -and $_.IPAddress -notmatch '^169\.254\.' } |
            Sort-Object SkipAsSource)
        if ($preferred.Count -gt 0) {
            return $preferred[0].IPAddress
        }
    }

    $fallback = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object { $_.IPAddress -notmatch '^127\.' -and $_.IPAddress -notmatch '^169\.254\.' -and $_.PrefixOrigin -ne 'WellKnown' } |
        Sort-Object InterfaceIndex, SkipAsSource |
        Select-Object -First 1)
    if ($fallback.Count -gt 0) {
        return $fallback[0].IPAddress
    }
    throw 'No usable LAN IPv4 address was detected. Connect the laptop to Wi-Fi or Ethernet and retry.'
}
function Get-LocalPythonPath {
    $command = Get-Command python -ErrorAction SilentlyContinue
    if (-not $command) {
        throw 'Python was not found on PATH.'
    }
    return $command.Source
}

function Get-LocalNpmPath {
    $command = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if (-not $command) {
        $command = Get-Command npm -ErrorAction SilentlyContinue
    }
    if (-not $command) {
        throw 'npm was not found on PATH.'
    }
    return $command.Source
}

function Get-DockerContainerId {
    $id = ((& docker ps -aq --filter "name=^$script:AcceptanceContainer`$" | Out-String).Trim())
    if ($LASTEXITCODE -ne 0) {
        throw 'Docker is not available. Start Docker Desktop and retry.'
    }
    return $id
}

function Test-DockerVolumeExists {
    $volumes = @(& docker volume ls --format '{{.Name}}')
    if ($LASTEXITCODE -ne 0) {
        throw 'Docker is not available. Start Docker Desktop and retry.'
    }
    return ($volumes -contains $script:AcceptanceVolume)
}

function Invoke-AcceptancePsql {
    param(
        [Parameter(Mandatory)][string]$Database,
        [Parameter(Mandatory)][string]$Sql,
        [string]$User = 'postgres'
    )
    & docker exec $script:AcceptanceContainer psql -v ON_ERROR_STOP=1 -U $User -d $Database -c $Sql
    if ($LASTEXITCODE -ne 0) {
        throw "PostgreSQL command failed for database '$Database'."
    }
}

function Set-AcceptanceRuntimeEnvironment {
    param(
        [Parameter(Mandatory)]$State,
        [Parameter(Mandatory)][string]$DatabaseUrl,
        [Parameter(Mandatory)][string]$LanAddress,
        [Parameter(Mandatory)][string]$JwtSecret
    )

    $frontendOrigins = @(
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        "http://$LanAddress`:5173"
    ) -join ','

    $env:DATABASE_URL = $DatabaseUrl
    $env:GMFN_DEV_MODE = '0'
    $env:GMFN_AUTO_CREATE_SCHEMA = '0'
    $env:GMFN_SECRET_KEY = $JwtSecret
    $env:GMFN_CORS_ORIGINS = $frontendOrigins
    $env:GMFN_FRONTEND_URL = "http://$LanAddress`:5173"
    $env:GSN_PUBLIC_APP_URL = "http://$LanAddress`:5173"
    $env:VITE_API_BASE_URL = "http://$LanAddress`:8012"

    $env:GMFN_ENABLE_RECONCILIATION_LOOP = '0'
    $env:GSN_ENABLE_SPOTLIGHT_RETENTION_LOOP = '0'
    $env:GSN_ENABLE_SPOTLIGHT_COMMERCIAL_RECONCILIATION_LOOP = '0'
    $env:GSN_ENABLE_WHATSAPP_FALLBACK_LOOP = '0'
    $env:GSN_ENABLE_SOCIAL_PUBLICATION_LOOP = '0'
    $env:GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED = '1'
    $env:GSN_SHOP_PRIVACY_AUTHORITY_V1_ENABLED = '1'
    $env:GSN_DIGITAL_APPRECIATION_PRACTICE_ENABLED = '1'

    foreach ($name in @(
        'GSN_WHATSAPP_ACCESS_TOKEN', 'GSN_WHATSAPP_PHONE_NUMBER_ID',
        'GSN_WHATSAPP_TEMPLATE_NAME', 'GSN_WHATSAPP_TEMPLATE_LANGUAGE',
        'GSN_WHATSAPP_GRAPH_VERSION', 'GSN_WHATSAPP_VERIFY_TOKEN',
        'GSN_WHATSAPP_APP_SECRET', 'TRUELAYER_CLIENT_ID', 'TRUELAYER_CLIENT_SECRET',
        'TRUELAYER_API_BASE_URL', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'
    )) {
        Remove-Item -Path "Env:$name" -ErrorAction SilentlyContinue
    }

        $environment = [ordered]@{
        apiUrl = "http://$LanAddress`:8012"
        frontendUrl = "http://$LanAddress`:5173"
        localhostFrontendUrl = 'http://127.0.0.1:5173'
        corsOrigins = $frontendOrigins
            whatsappAutomaticDelivery = 'disabled'
            socialPublicationLoop = 'disabled'
            publicMerchantDiscovery = 'local synthetic fixture only'
            digitalAppreciation = 'synthetic practice credits only'
            externalPayments = 'disabled'
        }
    if ($State -is [System.Collections.IDictionary]) {
        $State['Environment'] = $environment
    } else {
        $State | Add-Member -NotePropertyName Environment -NotePropertyValue $environment -Force
    }
}

function Test-AcceptanceHttp {
    param([Parameter(Mandatory)][string]$Url)
    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 5
        return [ordered]@{ ok = $true; status = [int]$response.StatusCode }
    } catch {
        return [ordered]@{ ok = $false; error = $_.Exception.Message }
    }
}
