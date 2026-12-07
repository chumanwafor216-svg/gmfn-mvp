$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')

$state = Read-AcceptanceState
if (-not $state) {
    Write-Host 'GSN local acceptance environment is not initialized.'
    exit 0
}

$containerId = Get-DockerContainerId
$containerState = if ($containerId) { (& docker inspect -f '{{.State.Status}}' $script:AcceptanceContainer).Trim() } else { 'absent' }
$api = Test-AcceptanceHttp -Url "http://127.0.0.1:$script:AcceptanceBackendPort/health"
$frontend = Test-AcceptanceHttp -Url "http://127.0.0.1:$script:AcceptanceFrontendPort/"

[pscustomobject]@{
    baseline = $state.repositoryBaseline
    container = $containerState
    persistentVolume = (Test-DockerVolumeExists)
    backendPid = $state.backendPid
    frontendPid = $state.frontendPid
    apiHealth = ($api | ConvertTo-Json -Compress)
    frontendHealth = ($frontend | ConvertTo-Json -Compress)
    laptopUrl = "http://127.0.0.1:$script:AcceptanceFrontendPort"
    phoneUrl = "http://$($state.lanAddress):$script:AcceptanceFrontendPort"
    whatsappAutomaticDelivery = 'disabled'
} | Format-List
