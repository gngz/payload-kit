---
"@payload-kit/oidc": minor
---

Add Post-Quantum Cryptography (PQC) support for RFC 9964 `ML-DSA-44`, `ML-DSA-65`, and `ML-DSA-87` ID token verification (requires Node.js >= 24.7.0 / OpenSSL 3.5+), expose configurable `allowedAlgorithms` with strict rejection of `none` and symmetric `HS*` algorithms, upgrade OIDC `state` signing to HKDF-SHA512 / HMAC-SHA512 with optional `stateSigningSecret`, and log verified `idTokenAlg`/`idTokenKid` metadata at debug level for cryptographic auditing.
