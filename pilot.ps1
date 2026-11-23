param(
    [Parameter(Mandatory)]
    [ValidateSet('start','stop','status','verify','backup','restore')]
    [string]$Action,
    [string]$Archive
)

$pilotArgs = @($Action)
if ($Action -eq 'restore') {
    if (!$Archive) { throw 'Indica el fitxer xifrat després de restore.' }
    $resolvedArchive = (Resolve-Path -LiteralPath $Archive -ErrorAction Stop).Path
    $pilotArgs += (wsl.exe -d Ubuntu-24.04 -u root -- wslpath -a -u ($resolvedArchive.Replace('\','/')))
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
}
$nodeBin = '/root/clubhoquei360-pilot/node-v24.16.0-linux-x64/bin'
$gitBin = (Get-Command git.exe -ErrorAction Stop).Source
$gitDir = wsl.exe -d Ubuntu-24.04 -u root -- wslpath -a -u ((Split-Path $gitBin).Replace('\','/'))
if ($LASTEXITCODE) { exit $LASTEXITCODE }
$pathArg = "PATH=${nodeBin}:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:${gitDir}"
wsl.exe -d Ubuntu-24.04 -u root --cd $PSScriptRoot -- env $pathArg CH360_STAGING_WORK=/root/clubhoquei360-pilot/state bash scripts/wsl-pilot.sh @pilotArgs
exit $LASTEXITCODE
