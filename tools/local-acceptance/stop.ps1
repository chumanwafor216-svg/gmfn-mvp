$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')

$state = Read-AcceptanceState
if ($state) {
    foreach ($property in @('backendPid', 'frontendPid')) {
        $pidValue = 0
        if ($null -ne $state.$property) {
            $pidValue = [int]$state.$property
        }
        if ($pidValue -gt 0) {
            $process = Get-Process -Id $pidValue -ErrorAction SilentlyContinue
            if ($process) {
                Stop-Process -Id $pidValue -Force
                Write-Host "Stopped $property process $pidValue."
            }
        }
    }
}

$containerId = Get-DockerContainerId
if ($containerId) {
    $running = (& docker inspect -f '{{.State.Running}}' $script:AcceptanceContainer).Trim()
    if ($running -eq 'true') {
        & docker stop $script:AcceptanceContainer | Out-Host
        if ($LASTEXITCODE -ne 0) { throw 'Docker could not stop the local PostgreSQL container.' }
    }
}
Write-Host 'Local acceptance services stopped. Persistent test storage was preserved.'
