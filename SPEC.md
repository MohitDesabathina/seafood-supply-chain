# Seafood Supply Chain

App 06, 2019 portfolio period. Implementation began December 2026. Synthetic traceability lab using Node, JavaScript Hyperledger Fabric chaincode and React. All temperature rules are fictional testing thresholds. No real product safety, legal or regulatory claims.

## Scope and acceptance

| ID | Rule | Evidence |
|---|---|---|
| S1 | Register a unique synthetic catch lot with integer grams, species code and custody. Record ordered events through retail and final sale. | Valid path, duplicate and bounds checks |
| S2 | Only the current custodian may offer custody. Only the named receiver may accept. Prevent conflicting offers and processing during transfer. | Actor and transition tests, multi-connection contention |
| S3 | Record synthetic sensor readings in integer tenths of a degree. A reading above the scenario limit of 40 creates a permanent alert. | Boundary and out-of-range tests, event and UI alert |
| S4 | Processing consumes whole lots and creates fresh descendants. Inputs have the same species. Output weights must exactly conserve grams. Recall identifies origins, downstream products and affected siblings through common inputs. | Split and merge graph, duplicate, cycle, atomic rollback, sold-lot recall |
| S5 | Organisation-specific custody and incoming lists. Regulator sees all lots. React workflow supports role switch, transfers, readings, processing, trace and recall. | Scoped views, keyboard and actual HTTP tests |
| S6 | Durable offline lite adapter runs the same chaincode on transactional SQLite. Detect corrupt state, reject malformed requests and repeated command IDs with different bodies. | Restart, process interruption, contention and empty cache verification |
| S7 | Full verification requires actual Docker Fabric peers, identities, successful endorsement and ordering. | Record tool availability and committed transaction IDs. A lite pass cannot close this gate. |

## Architecture and constraints

Use Fabric Contract API with context identity from getMSPID and a closed set of synthetic MSPs. Org1MSP lands catches, Org2MSP processes and sells, Org3MSP is optional retail, AuditMSP can recall. Chaincode uses point reads, sorted traversal, unique lot IDs, a receipt per request and transaction IDs on events. No wall clock, network fetches, floating-point weights or random generation inside chaincode. Model custody with pending offers. Preserve ancestry and never reuse consumed or sold inventory. A recall freezes related active lots, including any unsold lots still in transit. Past sales remain visible.

Lite uses explicit role simulation on loopback. It does not authenticate users or provide distributed consensus. Do not store private or real customer data. Use a pinned Node archive, npm lock, offline setup, restart tests, actual browser screenshots, license and vulnerability evidence and deterministic source package. Measure a populated graph with at least 1,000 lots, raw results, host metadata and p50/p95/p99. Fast target below 60 s.

## Initial self-review

A single mutable owner field loses custody history. Append the handoff and preserve every parent and child edge. A recall of a mixed output may implicate siblings from both origins, so traverse the connected production component conservatively. Total output weight must equal total consumed input. Alerts and regulatory recalls are independent. A pending transfer cannot override a recall. Validate the backend identity separately from the browser role picker. The full network remains a distinct requirement.
