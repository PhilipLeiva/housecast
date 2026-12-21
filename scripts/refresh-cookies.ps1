<#
.SYNOPSIS
  Rewrite cookies/cookies.txt from the cookies of Firefox on this PC.
.DESCRIPTION
  The container cannot read the Firefox profile, so this runs on the host: yt-dlp reads Firefox's
  cookies and writes them as a Netscape cookies.txt, which compose.yaml mounts read-only. Only
  cookies of the listed domains are kept, so the file holds your login for those sites and nothing
  else. Treat the result like a password. Firefox can stay open. The old file is replaced only
  when the new one has cookies in it.
.PARAMETER Domain
  Keep cookies for these domains and their subdomains. Default: YouTube and Google.
.PARAMETER Profile
  Firefox profile name or folder, passed to yt-dlp as firefox:<profile>. Default: the default profile.
.PARAMETER Output
  Where to write. Default: cookies/cookies.txt next to compose.yaml (or COOKIES_DIR when set).
.PARAMETER Url
  A page yt-dlp opens so that it saves the cookies. It is not downloaded.
#>
[CmdletBinding()]
param(
    [string[]]$Domain = @('youtube.com', 'google.com'),
    [string]$Profile = '',
    [string]$Output = '',
    [string]$Url = 'https://www.youtube.com/watch?v=jNQXAC9IVRw'
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
if (-not $Output) {
    $dir = if ($env:COOKIES_DIR) { $env:COOKIES_DIR } else { Join-Path $repo 'cookies' }
    $Output = Join-Path $dir 'cookies.txt'
}

# yt-dlp on PATH, else the Python module.
$ytdlp = Get-Command yt-dlp -ErrorAction SilentlyContinue
if ($ytdlp) { $cmd = @($ytdlp.Source) } else { $cmd = @('python', '-m', 'yt_dlp') }
$browser = if ($Profile) { "firefox:$Profile" } else { 'firefox' }

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("hc-cookies-{0}.txt" -f [guid]::NewGuid())
try {
    & $cmd[0] @($cmd[1..($cmd.Count)] | Where-Object { $_ }) --cookies-from-browser $browser --cookies $tmp --simulate --no-playlist --quiet --no-warnings --ignore-no-formats-error $Url | Out-Null
    if (-not (Test-Path $tmp)) { throw 'yt-dlp wrote no cookie file. Is Firefox installed and has it been started once?' }

    $keep = foreach ($line in Get-Content $tmp) {
        if ($line -match '^# ' -or $line.Trim() -eq '') { $line; continue }
        $host_ = ($line -split "`t")[0] -replace '^#HttpOnly_', '' -replace '^\.', ''
        foreach ($d in $Domain) {
            if ($host_ -eq $d -or $host_.EndsWith(".$d")) { $line; break }
        }
    }
    $count = @($keep | Where-Object { $_ -and $_ -notmatch '^#' }).Count
    if ($count -eq 0) { throw "No Firefox cookies for $($Domain -join ', '). Sign in there first; the old file is kept." }

    New-Item -ItemType Directory -Force (Split-Path $Output -Parent) | Out-Null
    # Netscape files must be plain UTF-8 without a byte order mark.
    [IO.File]::WriteAllLines($Output, [string[]]$keep, (New-Object Text.UTF8Encoding($false)))
    Write-Host "Wrote $count cookies for $($Domain -join ', ') to $Output."
}
finally {
    Remove-Item $tmp -Force -ErrorAction SilentlyContinue
}
