# Lite performance

Run node scripts/benchmark.cjs under the app-local Node 24.22.3. See [raw timings and machine metadata](docs/samples.json). A deterministic workload using seed 201906 creates 250 synthetic catches and splits each into three tracked lots. The resulting SQLite world state contains 1,000 lots. One client runs the same chaincode implementation locally. Commit timings include SQLite synchronous FULL. Network endorsement and ordering are excluded.

| Operation | Count | p50 ms | p95 ms | p99 ms |
|---|---:|---:|---:|---:|
| Four-lot trace | 500 | 0.079 | 0.158 | 0.245 |
| Temperature reading | 250 | 9.663 | 11.636 | 16.562 |
| Audit view of all lots | 50 | 9.900 | 12.917 | 17.332 |
| Four-lot recall | 100 | 9.582 | 10.816 | 13.263 |

Nearest-rank percentiles. The script asserts 400 recalled records at completion. These figures apply to many small components. They do not measure a single 1,000-node recall or a production Fabric network.

The committed JSON is a snapshot. A new run writes `.runtime/perf-*/samples.json` in a separate directory.
