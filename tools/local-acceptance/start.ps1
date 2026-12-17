param(
    [switch]$SkipFrontend,
    [string]$RepositoryBaseline = ''
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')

if ([string]::IsNullOrWhiteSpace($RepositoryBaseline)) {
    $RepositoryBaseline = $script:AcceptanceBaseline
}
if ($RepositoryBaseline -notmatch '^[0-9a-f]{40}$') {
    throw "Repository baseline must be a 40-character commit SHA: $RepositoryBaseline"
}

$repoRoot = Get-AcceptanceRepoRoot
$backendRoot = Join-Path $repoRoot 'gmfn_backend'
$frontendRoot = Join-Path $repoRoot 'frontend'
$state = Read-AcceptanceState
$containerId = Get-DockerContainerId
$volumeExists = Test-DockerVolumeExists

$head = (& git -C $repoRoot rev-parse HEAD).Trim()
if ($head -ne $RepositoryBaseline) {
    throw "Refusing to start against $head. This environment is pinned to $RepositoryBaseline."
}

if (-not $state) {
    if ($containerId -or $volumeExists) {
        throw 'Local acceptance state is missing while its container or volume exists. Refusing to guess credentials; run reset.ps1 -ConfirmReset only if the test evidence may be destroyed.'
    }
    $state = [ordered]@{
        schemaVersion = 1
        repositoryBaseline = $RepositoryBaseline
        container = $script:AcceptanceContainer
        volume = $script:AcceptanceVolume
        database = [ordered]@{
            name = $script:AcceptanceDatabase
            host = '127.0.0.1'
            port = $script:AcceptanceDatabasePort
            adminPassword = New-AcceptanceSecret
            migratorPassword = New-AcceptanceSecret
            runtimePassword = New-AcceptanceSecret
            authorityPassword = New-AcceptanceSecret
        }
        jwtSecret = New-AcceptanceSecret
        accounts = [ordered]@{
            buyer = [ordered]@{ email = 'buyer.acceptance@gsn.local'; password = New-AcceptanceSecret }
            seller = [ordered]@{ email = 'seller.acceptance@gsn.local'; password = New-AcceptanceSecret }
            observer = [ordered]@{ email = 'observer.acceptance@gsn.local'; password = New-AcceptanceSecret }
        }
    }
}

if ($state.repositoryBaseline -ne $RepositoryBaseline) {
    throw 'The saved local acceptance state belongs to another repository baseline.'
}

$lanAddress = Get-AcceptanceLanAddress
$state.lanAddress = $lanAddress
Write-AcceptanceState $state

if (-not $containerId) {
    Write-Host "Creating persistent local PostgreSQL container $script:AcceptanceContainer..."
    & docker run -d --name $script:AcceptanceContainer --restart no `
        -e "POSTGRES_DB=$script:AcceptanceDatabase" `
        -e "POSTGRES_USER=postgres" `
        -e "POSTGRES_PASSWORD=$($state.database.adminPassword)" `
        -p "127.0.0.1:$script:AcceptanceDatabasePort`:5432" `
        -v "$script:AcceptanceVolume`:/var/lib/postgresql" `
        postgres:18.3-alpine | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'Docker could not create the local PostgreSQL container.' }
} else {
    $running = (& docker inspect -f '{{.State.Running}}' $script:AcceptanceContainer).Trim()
    if ($running -ne 'true') {
        & docker start $script:AcceptanceContainer | Out-Host
        if ($LASTEXITCODE -ne 0) { throw 'Docker could not start the existing local PostgreSQL container.' }
    }
}

for ($attempt = 1; $attempt -le 30; $attempt++) {
    & docker exec $script:AcceptanceContainer pg_isready -U postgres -d $script:AcceptanceDatabase | Out-Null
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Seconds 1
    if ($attempt -eq 30) { throw 'PostgreSQL did not become ready within 30 seconds.' }
}

$roleSql = @"
DO `$`$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'gsn_taxonomy_owner') THEN CREATE ROLE gsn_taxonomy_owner NOLOGIN NOINHERIT; END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'gsn_migrator') THEN CREATE ROLE gsn_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT; END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'gsn_runtime') THEN CREATE ROLE gsn_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT; END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'gsn_taxonomy_authority') THEN CREATE ROLE gsn_taxonomy_authority LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT; END IF;
END `$`$;
ALTER ROLE gsn_taxonomy_owner NOLOGIN NOINHERIT;
ALTER ROLE gsn_migrator LOGIN PASSWORD '$($state.database.migratorPassword)';
ALTER ROLE gsn_runtime LOGIN PASSWORD '$($state.database.runtimePassword)';
ALTER ROLE gsn_taxonomy_authority LOGIN PASSWORD '$($state.database.authorityPassword)';
GRANT gsn_taxonomy_owner TO gsn_migrator;
GRANT CONNECT ON DATABASE $script:AcceptanceDatabase TO gsn_migrator, gsn_runtime, gsn_taxonomy_authority;
GRANT CREATE, TEMPORARY ON DATABASE $script:AcceptanceDatabase TO gsn_migrator;
GRANT CREATE ON DATABASE $script:AcceptanceDatabase TO gsn_taxonomy_owner;
ALTER SCHEMA public OWNER TO gsn_migrator;
GRANT USAGE, CREATE ON SCHEMA public TO gsn_migrator;
GRANT USAGE ON SCHEMA public TO gsn_runtime, gsn_taxonomy_authority;
"@
Invoke-AcceptancePsql -Database $script:AcceptanceDatabase -Sql $roleSql

$migratorUrl = "postgresql+psycopg://gsn_migrator:$($state.database.migratorPassword)@127.0.0.1:$script:AcceptanceDatabasePort/$script:AcceptanceDatabase"
$runtimeUrl = "postgresql+psycopg://gsn_runtime:$($state.database.runtimePassword)@127.0.0.1:$script:AcceptanceDatabasePort/$script:AcceptanceDatabase"
Set-AcceptanceRuntimeEnvironment -State $state -DatabaseUrl $migratorUrl -LanAddress $lanAddress -JwtSecret $state.jwtSecret

Push-Location $backendRoot
try {
    Write-Host 'Applying Alembic migrations as gsn_migrator...'
    & (Get-LocalPythonPath) -m alembic upgrade head
    if ($LASTEXITCODE -ne 0) { throw 'Alembic upgrade failed.' }
} finally {
    Pop-Location
}

$accessSql = @"
GRANT USAGE ON SCHEMA public TO gsn_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO gsn_runtime;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO gsn_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE gsn_migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO gsn_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE gsn_migrator IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO gsn_runtime;
"@
Invoke-AcceptancePsql -Database $script:AcceptanceDatabase -Sql $accessSql

Set-AcceptanceRuntimeEnvironment -State $state -DatabaseUrl $runtimeUrl -LanAddress $lanAddress -JwtSecret $state.jwtSecret
$env:PYTHONPATH = $backendRoot
$env:GSN_ACCEPTANCE_BUYER_EMAIL = $state.accounts.buyer.email
$env:GSN_ACCEPTANCE_BUYER_PASSWORD = $state.accounts.buyer.password
$env:GSN_ACCEPTANCE_SELLER_EMAIL = $state.accounts.seller.email
$env:GSN_ACCEPTANCE_SELLER_PASSWORD = $state.accounts.seller.password
$env:GSN_ACCEPTANCE_OBSERVER_EMAIL = $state.accounts.observer.email
$env:GSN_ACCEPTANCE_OBSERVER_PASSWORD = $state.accounts.observer.password

Push-Location $backendRoot
try {
    Write-Host 'Seeding synthetic buyer, seller, observer and community idempotently...'
    & (Get-LocalPythonPath) (Join-Path $repoRoot 'tools\local-acceptance\seed_acceptance.py')
    if ($LASTEXITCODE -ne 0) { throw 'Synthetic acceptance seed failed.' }
} finally {
    Pop-Location
}

if ($state -is [System.Collections.IDictionary]) {
    $state['backendPid'] = $null
    $state['frontendPid'] = $null
} else {
    $state | Add-Member -NotePropertyName backendPid -NotePropertyValue $null -Force
    $state | Add-Member -NotePropertyName frontendPid -NotePropertyValue $null -Force
}
$logs = Join-Path (Get-AcceptanceStateRoot) 'logs'
$pythonPath = Get-LocalPythonPath
$backendLog = Join-Path $logs 'backend.log'
$backendErrorLog = Join-Path $logs 'backend.err.log'
$backendProcess = Start-Process -FilePath $pythonPath -WorkingDirectory $backendRoot `
    -ArgumentList @('-m', 'uvicorn', 'app.main:app', '--host', '0.0.0.0', '--port', "$script:AcceptanceBackendPort") `
    -RedirectStandardOutput $backendLog -RedirectStandardError $backendErrorLog -PassThru
$state.backendPid = $backendProcess.Id

if (-not $SkipFrontend) {
    $npmPath = Get-LocalNpmPath
    $frontendLog = Join-Path $logs 'frontend.log'
    $frontendErrorLog = Join-Path $logs 'frontend.err.log'
    $frontendProcess = Start-Process -FilePath $npmPath -WorkingDirectory $frontendRoot `
        -ArgumentList @('run', 'dev', '--', '--host', '0.0.0.0', '--port', "$script:AcceptanceFrontendPort") `
        -RedirectStandardOutput $frontendLog -RedirectStandardError $frontendErrorLog -PassThru
    $state.frontendPid = $frontendProcess.Id
}

Write-AcceptanceState $state

for ($attempt = 1; $attempt -le 30; $attempt++) {
    $apiHealth = Test-AcceptanceHttp -Url "http://127.0.0.1:$script:AcceptanceBackendPort/health"
    $frontendHealth = if ($SkipFrontend) { [ordered]@{ ok = $true; skipped = $true } } else { Test-AcceptanceHttp -Url "http://127.0.0.1:$script:AcceptanceFrontendPort/" }
    if ($apiHealth.ok -and $frontendHealth.ok) { break }
    Start-Sleep -Seconds 1
    if ($attempt -eq 30) {
        throw "Local services did not become healthy. API=$($apiHealth | ConvertTo-Json -Compress) Frontend=$($frontendHealth | ConvertTo-Json -Compress)"
    }
}

$health = [ordered]@{
    api = Test-AcceptanceHttp -Url "http://127.0.0.1:$script:AcceptanceBackendPort/health"
    frontend = if ($SkipFrontend) { [ordered]@{ ok = $true; skipped = $true } } else { Test-AcceptanceHttp -Url "http://127.0.0.1:$script:AcceptanceFrontendPort/" }
    checkedAt = (Get-Date).ToUniversalTime().ToString('o')
}
$apiLanReachable = $false
$frontendLanReachable = $false
for ($probeAttempt = 1; $probeAttempt -le 5; $probeAttempt++) {
    $apiLanReachable = (Test-AcceptanceHttp -Url "http://$lanAddress`:$script:AcceptanceBackendPort/health").ok
    $frontendLanReachable = (Test-AcceptanceHttp -Url "http://$lanAddress`:$script:AcceptanceFrontendPort/").ok
    if ($apiLanReachable -and $frontendLanReachable) { break }
    Start-Sleep -Seconds 1
}
$network = [ordered]@{
    firewallProfiles = @(Get-NetFirewallProfile -ErrorAction SilentlyContinue | Select-Object Name, Enabled)
    apiPortReachableFromLaptop = $apiLanReachable
    frontendPortReachableFromLaptop = $frontendLanReachable
}
if ($state -is [System.Collections.IDictionary]) {
    $state['health'] = $health
    $state['network'] = $network
} else {
    $state | Add-Member -NotePropertyName health -NotePropertyValue $health -Force
    $state | Add-Member -NotePropertyName network -NotePropertyValue $network -Force
}
Write-AcceptanceState $state

Write-Host ''
Write-Host 'GSN local acceptance environment is running.' -ForegroundColor Green
Write-Host "Laptop URL: http://127.0.0.1:$script:AcceptanceFrontendPort"
Write-Host "Phone URL:  http://$lanAddress`:$script:AcceptanceFrontendPort"
Write-Host "API health: http://$lanAddress`:$script:AcceptanceBackendPort/health"
Write-Host ''
Write-Host 'Synthetic login details:' -ForegroundColor Yellow
Write-Host "Buyer:    $($state.accounts.buyer.email) / $($state.accounts.buyer.password)"
Write-Host "Seller:   $($state.accounts.seller.email) / $($state.accounts.seller.password)"
Write-Host "Observer: $($state.accounts.observer.email) / $($state.accounts.observer.password)"
Write-Host 'Community: GSN Local Acceptance Circle (GSN-LOCAL-ACCEPT)'
Write-Host ''
Write-Host 'Automatic WhatsApp, external payment providers and production databases are disabled.' -ForegroundColor Cyan
Write-Host 'No browser or physical-phone acceptance has been performed by this command.' -ForegroundColor Cyan
