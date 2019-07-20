param([ValidateSet("online","offline")][string]$Mode="online")
$ErrorActionPreference="Stop"
. "$PSScriptRoot/bootstrap.ps1" $Mode
$flags=@('--ignore-scripts','--no-fund','--no-audit','--fetch-retries=1')
if($Mode -eq 'offline'){$flags+='--offline'}
if (!(Test-Path node_modules)){
    npm.cmd ci @flags
    if($LASTEXITCODE){throw 'npm install failed'}
} else {
    npm.cmd ls --all --offline | Out-Null
    if($LASTEXITCODE){throw 'Dependency mismatch. Rebuild in a clean copy.'}
}
node scripts/build.mjs
if ($LASTEXITCODE){throw 'Browser build failed'}
node -p "require('fabric-shim/package.json').version"
if ($LASTEXITCODE){throw 'Fabric shim unavailable'}
