# Run the actual batch launchers on a Windows runner with a recording Docker CLI.
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$bin = Join-Path $env:RUNNER_TEMP 'Library tests & spaces'
New-Item -ItemType Directory -Path $bin | Out-Null
$env:PATH = "$bin;$env:PATH"
$env:DOCKER_CONTEXT = ''
$env:DOCKER_HOST = ''
$env:TRACE = Join-Path $bin 'calls.txt'
Add-Type -OutputType ConsoleApplication -OutputAssembly (Join-Path $bin 'docker.exe') -TypeDefinition @'
using System;
using System.IO;
public static class DockerStub {
    public static int Main(string[] args) {
        string request = string.Join(" ", args);
        File.AppendAllText(Environment.GetEnvironmentVariable("TRACE"), request + "\n");
        if (request.StartsWith("context inspect ")) Console.WriteLine(Environment.GetEnvironmentVariable("ENDPOINT"));
        if (request.StartsWith("info ")) Console.WriteLine(Environment.GetEnvironmentVariable("ENGINE"));
        if (request.StartsWith("image inspect ")) return Environment.GetEnvironmentVariable("CACHED") == "yes" ? 0 : 1;
        if (request.Contains(" exec home ") && Environment.GetEnvironmentVariable("DENY") == "yes") return 1;
        return 0;
    }
}
'@
$env:ENDPOINT = 'npipe:////./pipe/dockerDesktopLinuxEngine'
$env:ENGINE = 'linux 28.0.1 x86_64'
$env:CACHED = 'no'
$env:DENY = 'no'
function Invoke-LibraryTest([string]$Launcher, [bool]$Success, [string]$Required, [string]$Forbidden) {
    Set-Content -LiteralPath $env:TRACE -Value ''
    & $Launcher start
    $code = $LASTEXITCODE
    $trace = Get-Content -LiteralPath $env:TRACE -Raw
    if (($code -eq 0) -ne $Success -or $trace -notmatch $Required -or $trace -match $Forbidden) {
        throw "Unexpected launcher result ($code) $trace"
    }
}
$git = Join-Path $root 'local.cmd'
$bundle = Join-Path $bin 'Start Von.cmd'
python packaging/library/test_pack.py --windows-fixture "$bin"
if ($LASTEXITCODE -ne 0) { throw 'Fixture failed' }
Invoke-LibraryTest $git $true ' build home' 'down|prune'
Invoke-LibraryTest $bundle $true 'scripts.local_home.owner' 'down|prune'
$env:CACHED = 'yes'
Invoke-LibraryTest $bundle $true 'up -d --wait --no-build --pull never home' ' build home'
$env:DENY = 'yes'
Invoke-LibraryTest $bundle $false 'scripts.local_home.owner' 'down|prune'
$env:DENY = 'no'
$env:DOCKER_HOST = 'tcp://other.invalid:2375'
Invoke-LibraryTest $bundle $false 'context inspect' 'info |compose -p'
$env:DOCKER_HOST = ''
foreach ($engine in 'linux 27.1.0 x86_64','windows 29.0.0 x86_64','linux 29.0.0 arm64','broken') {
    $env:ENGINE = $engine
    Invoke-LibraryTest $bundle $false 'info ' 'compose -p'
}
$env:ENGINE = 'linux 29.0.0 x86_64'
$env:CACHED = 'no'
Add-Content -LiteralPath (Join-Path $bin 'application.tar.gz') -Value 'broken'
Invoke-LibraryTest $bundle $false 'image inspect' 'compose -p'

# End on a real retry. The Actions shell propagates the last native exit code,
# including an expected denial, even after every assertion has succeeded.
python packaging/library/test_pack.py --windows-fixture "$bin"
if ($LASTEXITCODE -ne 0) { throw 'Replacement fixture failed' }
Invoke-LibraryTest $bundle $true ' build home' 'down|prune'
Write-Host 'PASS launcher checks and recovery after replacing a damaged download'
