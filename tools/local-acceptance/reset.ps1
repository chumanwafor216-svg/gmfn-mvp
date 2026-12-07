param(
    [switch]$ConfirmReset
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')

if (-not $ConfirmReset) {
    throw 'Reset is destructive to local test evidence. Re-run with -ConfirmReset only when you intend to remove the local container, volume and credentials.'
}

& (Join-Path $PSScriptRoot 'stop.ps1')
$containerId = Get-DockerContainerId
if ($containerId) {
    & docker rm $script:AcceptanceContainer | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'Docker could not remove the local PostgreSQL container.' }
}
if (Test-DockerVolumeExists) {
    & docker volume rm $script:AcceptanceVolume | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'Docker could not remove the local PostgreSQL volume.' }
}
$stateRoot = Get-AcceptanceStateRoot
Remove-Item -LiteralPath $stateRoot -Recurse -Force
Write-Host 'Local acceptance container, persistent volume, credentials and logs removed.'
