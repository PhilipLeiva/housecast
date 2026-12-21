<#
.SYNOPSIS
  Run refresh-cookies.ps1 every few hours through Windows Task Scheduler.
.DESCRIPTION
  Registers (or replaces) a task for the current user; it needs your signed-in session to
  read Firefox. Run it again after moving the repository.
.PARAMETER Hours
  Interval between runs.
.PARAMETER Remove
  Delete the task instead.
#>
[CmdletBinding()]
param(
    [int]$Hours = 6,
    [switch]$Remove
)

$ErrorActionPreference = 'Stop'
$task = 'Housecast refresh cookies'

if ($Remove) {
    Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue | Unregister-ScheduledTask -Confirm:$false
    return
}

$script = Join-Path $PSScriptRoot 'refresh-cookies.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Hours $Hours)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $task -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
Write-Host "Scheduled '$task' every $Hours hours."
