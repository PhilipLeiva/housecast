<#
.SYNOPSIS
  Run refresh-cookies.ps1 every few hours, and on the app's button, through Windows Task Scheduler.
.DESCRIPTION
  Registers (or replaces) a task for the current user; it needs your signed-in session to
  read Firefox. Run it again after moving the repository.
.PARAMETER Hours
  Interval between runs.
.PARAMETER Remove
  Delete both tasks instead.
#>
[CmdletBinding()]
param(
    [int]$Hours = 6,
    [switch]$Remove
)

$ErrorActionPreference = 'Stop'
$task = 'Housecast refresh cookies'

$watch = 'Housecast cookie button'

if ($Remove) {
    foreach ($name in $task, $watch) {
        Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue | Stop-ScheduledTask
        Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue | Unregister-ScheduledTask -Confirm:$false
    }
    return
}

$script = Join-Path $PSScriptRoot 'refresh-cookies.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Hours $Hours)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $task -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
Write-Host "Scheduled '$task' every $Hours hours."

# The app's "Refresh cookies" button: a loop that waits for it. No time limit, and started again if it stops.
$script = Join-Path $PSScriptRoot 'watch-cookie-refresh.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName $watch -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName $watch
Write-Host "Scheduled '$watch': the app's Refresh cookies button now works."
