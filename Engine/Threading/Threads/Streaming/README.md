# 🧩 `Engine/Threading/Threads/Streaming/`

> **TL;DR**: Dual-path SSD random-access and HDD elevator-coalesced sequential streaming thread for .Space and ThumbnailSheet pages (2 source/header/shader files under `Engine/Threading/Threads/Streaming/`).

---

## Files

| File | Purpose |
| :--- | :--- |
| `DocumentStreamThread.cpp` | Implementation of dual-path SSD random-access and HDD elevator-coalesced sequential streaming thread |
| `DocumentStreamThread.h` | Dual-path SSD random-access and HDD elevator-coalesced sequential streaming thread for .Space and ThumbnailSheet pages |

## Namespaces & Primary Types

- **Namespaces**: `Frontier::Threading`
- **Primary Types**: `StorageHardwareTier`, `StreamSliceRequest`, `AssetStreamReading`, `DocumentStreamThread`

## Usage

```cpp
#include "Engine/Threading/Threads/Streaming/DocumentStreamThread.h"

using namespace Frontier::Threading;
StorageHardwareTier Instance {};
```

## Build & Verification

- Built as part of `FrontierEngine` in root `CMakeLists.txt` (ISO C++20).
- Validated by the repository's CTest suites under `Exhibits/` (`ctest --test-dir build-editor --output-on-failure`).
