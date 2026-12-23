<#
.SYNOPSIS
  Run refresh-cookies.ps1 when the app's "Refresh cookies" button asks for it.
.DESCRIPTION
  The container cannot start anything on this PC. It leaves a file named "request" in a folder it
  shares with the PC; this loop sees it, runs the refresh and writes result.json back. The request
  holds only an id, so the app can ask for this one thing and nothing else.
  schedule-refresh-cookies.ps1 keeps it running through Windows Task Scheduler.
.PARAMETER Dir
  The shared folder. Default: refresh/ next to compose.yaml (or COOKIES_REFRESH_DIR when set).
#>
[CmdletBinding()]
param([string]$Dir = '')

$ErrorActionPreference = 'Stop'
if (-not $Dir) {
    $Dir = if ($env:COOKIES_REFRESH_DIR) { $env:COOKIES_REFRESH_DIR } else { Join-Path (Split-Path $PSScriptRoot -Parent) 'refresh' }
}
New-Item -ItemType Directory -Force $Dir | Out-Null
$refresh = Join-Path $PSScriptRoot 'refresh-cookies.ps1'
$utf8 = New-Object Text.UTF8Encoding($false)
$request = Join-Path $Dir 'request'

while ($true) {
    try {
        [IO.File]::WriteAllText((Join-Path $Dir 'alive'), (Get-Date -Format o), $utf8)
        if (Test-Path $request) {
            $id = ([IO.File]::ReadAllText($request)).Trim()
            Remove-Item $request -Force
            if ($id -match '^[0-9a-f-]{36}$') {
                try {
                    & $refresh | Out-Null
                    $result = @{ id = $id; ok = $true; message = 'cookies.txt was written from Firefox.' }
                }
                catch {
                    $result = @{ id = $id; ok = $false; message = $_.Exception.Message }
                }
                [IO.File]::WriteAllText((Join-Path $Dir 'result.json'), ($result | ConvertTo-Json -Compress), $utf8)
            }
        }
    }
    catch {
        Write-Warning $_.Exception.Message
    }
    Start-Sleep -Seconds 2
}
