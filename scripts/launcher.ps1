#requires -Version 7
$ErrorActionPreference='Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
if(Test-Path .runtime/harbor.sqlite){throw 'Use a fresh release copy for the launcher check'}
function Invoke-HarborLab([string]$route,[hashtable]$payload){
    Invoke-RestMethod "http://127.0.0.1:8761/$route" -Method Post -Headers @{'X-Harbor'='demo'} -ContentType 'application/json' -Body ($payload|ConvertTo-Json -Depth 7 -Compress)
}
foreach ($phase in 'save','read'){
    $shell=Start-Process -FilePath $env:ComSpec -ArgumentList '/d /c run.bat' -WindowStyle Hidden -PassThru -RedirectStandardOutput ".runtime/$phase.out" -RedirectStandardError ".runtime/$phase.log"
    $child=$null
    try {
        $until=[datetime]::UtcNow.AddSeconds(90)
        do {
            Start-Sleep -Milliseconds 400
            if ($shell.HasExited -or [datetime]::UtcNow -gt $until){throw 'Launcher unavailable. Check port 8761.'}
            $child=Get-CimInstance Win32_Process -Filter "ParentProcessId=$($shell.Id) AND Name='node.exe'" |
                Where-Object {$_.ExecutablePath -eq (Resolve-Path '.tools/node-v24.22.3-win-x64/node.exe').Path -and $_.CommandLine.Contains('src/server.cjs')}
        } until ($child -and (Select-String -Path ".runtime/$phase.out" -SimpleMatch 'Harbor lite' -Quiet))
        $landing=@{org=1;request='land-test';action=@{op='land';id='COD-7';grams=500;species='COD'}}
        if ($phase -eq 'save'){
            Invoke-HarborLab submit $landing | Out-Null
            Invoke-HarborLab submit @{org=1;request='read-test';action=@{op='read';id='COD-7';tenths=52}} | Out-Null
        }
        $lots=Invoke-HarborLab lots @{org=1}
        if ($lots.Count -ne 1 -or $lots[0].id -ne 'COD-7' -or !$lots[0].alert -or $lots[0].grams -ne 500 -or $lots[0].events.Count -ne 2){throw 'Unexpected stored catch'}
        Invoke-HarborLab submit $landing | Out-Null
        Write-Output "PASS run.bat $phase with persisted catch and temperature alert"
    } finally {
        if ($child -and !$shell.HasExited) {
            $running=Get-CimInstance Win32_Process -Filter "ProcessId=$($child.ProcessId)"
            if ($running.ParentProcessId -eq $shell.Id -and $running.CreationDate -eq $child.CreationDate){
                Stop-Process -Id $child.ProcessId
            }
        }
        if (!$shell.WaitForExit(5000)){Stop-Process -Id $shell.Id}
    }
}
