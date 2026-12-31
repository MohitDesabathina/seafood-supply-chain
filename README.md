# Seafood Supply Chain

Trace a synthetic seafood lot through custody changes, processing and sale. The chaincode follows linked lots to identify the scope of a recall while avoiding duplicate weight totals for processed inputs.

[Implementation](chaincode/index.cjs) · [Tests](test/trace.test.cjs) · [Specification](SPEC.md) · [Screenshot](docs/processor-light.png) · [CI runs](https://github.com/MohitDesabathina/seafood-supply-chain/actions/workflows/ci.yml)

[Regression test](https://github.com/MohitDesabathina/seafood-supply-chain/blob/635d8df46eb18d82e94980503808d9e6c5bce98f/test/trace.test.cjs#L52) · Trace a recall through split and merged lots and check that the total weight is conserved.

> **Project history.** The [traceability specification](https://github.com/MohitDesabathina/seafood-supply-chain/blob/1c7bbdca8e81f63b1ec49383a0b369bec1a43df5/SPEC.md#L3) identifies 2019 as a portfolio period and December 2026 as the start of implementation. Commit dates include reconstructed milestones. Published on GitHub in December 2026. [Development notes](STATUS.md) explain the dates and the scope of the tests.

In Recall desk, choose **Review recall**. Sold, pending and in-custody weights count each terminal lot once.
Processed inputs and siblings remain in the freeze scope. The ledger checks the reviewed revision again
when you confirm. A new reading or custody event requires a fresh review. The original unversioned
recall API remains available for legacy clients. Only the audit role receives exposure details.
These simulated records do not establish actual product safety or notify any party.

Synthetic demonstration. See SPEC.md and STATUS.md. Lite mode uses a local simulated Fabric context. No live seafood or sensor data.

## Windows x64

In a fresh directory run setup.bat online, then run.bat. Open http://127.0.0.1:8761/ and use Ctrl+C to stop. For offline installation transfer the verified matching Node ZIP in .tools and .tools/npm/_cacache to the same relative paths in a fresh extraction. Run setup.bat offline. The lock pins npm package integrity and node.lock pins the Node archive.

Land a synthetic catch, record a reading, offer it to processing and switch roles to accept it. Split the weight, transfer one output to retail and record a sale. Recall its sibling as auditor and inspect both traces. All roles are selectable locally. Anyone with local access can change state. Keep .runtime/harbor.sqlite private. Use synthetic identifiers only. The alert threshold is illustrative.

Run verify.bat fast for the build and tests. Use verify.bat lite for recovery and Chrome too. Run verify.bat full for the additional Fabric check. PowerShell 7 can run scripts/release.ps1 -Online to generate repeat ZIPs, check cache failure cases, test both setup modes and restart the Windows launcher. Full checks in clean copies report exit 2 without dedicated credentials. Evidence is written beside the ZIP under .runtime.

## macOS

Shell counterparts are supplied for x64 and arm64. Use sh setup.sh online, sh run.sh and sh verify.sh lite. Cache the platform-specific Node tarball and npm cache for sh setup.sh offline. Use sh verify.sh full with the dedicated network. macOS is not runtime-verified.

## Fabric lab

The UI uses SQLite only. The separate Gateway integration requires Docker and an already deployed isolated test network. Provision the package entry point as harbor on harbor-lab. Keep deployment input free of .runtime, credentials, caches and developer data. Network provisioning is external. Supply .runtime/fabric-local.json with syntheticOnly set to true, channel set to harbor-lab, chaincode set to harbor, and members keyed by AuditMSP, Org1MSP, Org2MSP and Org3MSP. Each member has an integer loopback port, TLS host name in host, and local file paths certificate, key and tlsRoot. Use disposable test identities only. Do not package this file. Run full verification in this configured copy. The check writes nine transactions and verifies their commit IDs and recall state.

## Evidence

S1–S4 are covered by test/trace.test.cjs and test/storage.test.cjs. S5 uses test/http.test.cjs, scripts/browser.mjs and the screenshots in docs. S6 adds scripts/recovery.cjs and scripts/launcher.ps1. S7 requires scripts/network.cjs and remains blocked. See BENCHMARK.md for local measurements and THIRD-PARTY.md for licensing.
