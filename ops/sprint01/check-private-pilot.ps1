# Read-only pilot diagnosis. Never log response bodies, tailnet IDs or credentials.
param([ValidatePattern('^[0-9a-f]{7,40}$')][string]$Revision = 'ed4f242')
$ErrorActionPreference = 'Stop'
$failed = [System.Collections.Generic.List[string]]::new()
function Test-PilotCondition([string]$Name, [scriptblock]$Condition) {
    try {
        if (& $Condition) {
            Write-Output "OK $Name"
            return
        }
    } catch { }
    $failed.Add($Name)
    Write-Output "FAIL $Name"
}
$task = Get-ScheduledTask -TaskName 'ClubHoquei360 IHC - Pilot local' -ErrorAction SilentlyContinue
Test-PilotCondition 'Windows logon recovery' {
    $task.State -eq 'Running' -and $task.Settings.RestartCount -gt 0 -and
        $task.Triggers.CimClass.CimClassName -contains 'MSFT_TaskLogonTrigger'
}
Test-PilotCondition 'WSL PostgreSQL' {
    wsl.exe -d Ubuntu-24.04 -u root -- docker exec ch360_ihc_main_db pg_isready -q -U postgres
    $LASTEXITCODE -eq 0
}
Test-PilotCondition 'Docker isolation' {
    $internal = wsl.exe -d Ubuntu-24.04 -u root -- docker network inspect ch360_ihc_main_isolated --format '{{.Internal}}'
    $containers = wsl.exe -d Ubuntu-24.04 -u root -- docker inspect --format '{{.State.Running}} {{len .HostConfig.PortBindings}} {{len .NetworkSettings.Networks}} {{if index .NetworkSettings.Networks "ch360_ihc_main_isolated"}}private{{end}}' ch360_ihc_main_db ch360_ihc_main_auth ch360_ihc_main_rest
    $internal -eq 'true' -and @($containers -eq 'true 0 1 private').Count -eq 3
}
Test-PilotCondition 'Loopback listeners' {
    $ports = Get-NetTCPConnection -State Listen -LocalPort 46382,56382,56327 -ErrorAction SilentlyContinue
    $ports.LocalPort -contains 46382 -and @($ports | Where-Object LocalAddress -NotIn '127.0.0.1','::1').Count -eq 0
}
$local = 'http://127.0.0.1:46382'
$ts = Join-Path $env:ProgramFiles 'Tailscale/tailscale.exe'
$node = & $ts status --json | ConvertFrom-Json
$dns = $node.Self.DNSName.TrimEnd('.')
$config = & $ts serve status --json | ConvertFrom-Json
Test-PilotCondition 'Private HTTPS only' {
    $node.BackendState -eq 'Running' -and $dns.EndsWith('.ts.net') -and
        $config.TCP.'443'.HTTPS -and $config.Web."${dns}:443".Handlers.'/'.Proxy -eq $local -and
        @($config.AllowFunnel.PSObject.Properties | Where-Object Value -EQ $true).Count -eq 0
}
function Test-PilotOrigin([string]$Label, [string]$Origin) {
    Test-PilotCondition "$Label revision" {
        $headers = curl.exe --noproxy '*' -fsSI --max-time 10 "$Origin/"
        $LASTEXITCODE -eq 0 -and ($headers -match "^X-ClubHoquei360-Revision: $Revision[0-9a-f]*$")
    }
    foreach ($probe in @(
        @{path='/auth/v1/health'; code='200'},
        @{path='/rest/v1/teams'; code='401'},
        @{path='/auth/v1/admin/users'; code='404'}
    )) {
        Test-PilotCondition "$Label $($probe.path)" {
            $code = curl.exe --noproxy '*' -s --max-time 10 -o NUL -w '%{http_code}' "$Origin$($probe.path)"
            $LASTEXITCODE -eq 0 -and $code -eq $probe.code
        }
    }
}
Test-PilotOrigin 'Local' $local
if ($dns -match '^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$') {
    Test-PilotOrigin 'HTTPS' "https://$dns"
} else { $failed.Add('Private DNS') }
if ($failed.Count) { throw "Failed checks: $($failed -join ', ')" }
