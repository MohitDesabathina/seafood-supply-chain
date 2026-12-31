# Development notes

GitHub records December 30, 2026 (UTC) as the creation date of this repository. Earlier commit dates include reconstructed milestones and cannot establish the original development timeline.

OpenAI Codex assisted with documentation and CI configuration. See the [workflow](.github/workflows/ci.yml) for the checks it runs and [GitHub Actions](https://github.com/MohitDesabathina/seafood-supply-chain/actions/workflows/ci.yml) for results by commit. The [benchmark notes](BENCHMARK.md) describe the available measurements.

## Historical log

The entries below retain the original build notes. Pending tasks, local paths and packaging results reflect those runs. Some referenced files are outside this repository. Follow the [README](README.md) for current instructions.

# App 06

Building. Inspected approval row and portfolio. No previous directory. Get-Command found no Docker, Podman, nerdctl, peer or orderer. Standard Docker Desktop executable absent. wsl.exe --list --quiet exited 1 reporting WSL is not installed. System-wide installs are outside scope. No network endorsement or ordering result.

## Fabric contract and lite state checkpoint

Node 24.22.3 verified from app-local archive. npm.cmd install --ignore-scripts --prefer-offline --no-audit --no-fund --fetch-retries=1 exited 0 with 84 packages. First node --test test/trace.test.cjs exited 1 with missing ledger.cjs. Added Fabric Contract API 2.5.8 implementation and SQLite world state adapter. npm.cmd test exited 0 in 2.118 s, two tests. Coverage includes command replay, duplicate IDs, integer weights, custody permissions, threshold, durable alert history, split and merge mass balance, sold and in-transit recall and an unrelated lot. Six lots were recalled. No deployment claim.

## Storage and dispatcher checkpoint

npm.cmd test exited 0 in 4.300 s. Six tests passed including real Fabric bootstrap and transaction metadata introspection. Two child connections competed to offer the same lot, one succeeded and one returned Pending. Injected failure on output two rolled back both parent and first output. Retry, inherited alerts, competing lock and unchanged bytes after rejecting three unsuitable stores passed. npm.cmd audit --json exited 0 with no reported findings in docs/audit.json.

Rechecked Docker-compatible local alternatives. No docker, podman, nerdctl, containerd, finch, rdctl, peer or orderer executable. No configured DOCKER_HOST, FABRIC_CFG_PATH, CORE_PEER_ADDRESS or FABRIC_GATEWAY_ENDPOINT. No other app's runtime was started. The full network gate is open.

## Next action

Run pwsh -NoProfile -File scripts/release.ps1 -Online and retain exact results alongside the release. Full Fabric verification is blocked until a dedicated local deployment is available.

## Local implementation and verification

Added HTTP and React, Windows and macOS scripts, Gateway probe, release and launcher tests. node scripts/benchmark.cjs exited 0 with 1,000 lots and trace p95 0.158 ms. npm.cmd test exited 0 with seven tests. node scripts/browser.mjs exited 0 and all three retained screenshots were inspected. npm.cmd audit --json exited 0 after Gateway installation with zero findings. verify.bat full exited 2 in 12.335 s. Seven tests, crash recovery and Chrome passed before the network gate reported "BLOCKED Fabric verification. Docker CLI missing. Dedicated local network configuration missing." No real commits observed. No independent audit.
