#!/usr/bin/env python3
"""Generate build-directory-only SplitMix64-XOR obfuscated GameClient EOS credentials header."""

from __future__ import annotations

import argparse
import os
import secrets
import sys
from pathlib import Path

MASK_U64 = 0xFFFFFFFFFFFFFFFF


def advance_splitmix64(state: int) -> tuple[int, int]:
    state = (state + 0x9E3779B97F4A7C15) & MASK_U64
    mixed = state
    mixed = ((mixed ^ (mixed >> 30)) * 0xBF58476D1CE4E5B9) & MASK_U64
    mixed = ((mixed ^ (mixed >> 27)) * 0x94D049BB133111EB) & MASK_U64
    return state, (mixed ^ (mixed >> 31)) & MASK_U64


def encode_obfuscated_bytes(plaintext: str, seed: int) -> list[int]:
    stream_state = (seed ^ 0xA5A55A5AF0F00F0F) & MASK_U64
    masked: list[int] = []
    for index, raw_byte in enumerate(plaintext.encode("ascii")):
        stream_state, word = advance_splitmix64(stream_state)
        pad_byte = (word >> ((index & 7) * 8)) & 0xFF
        masked.append(raw_byte ^ pad_byte)
    return masked


def verify_ascii_credential(token: str) -> bool:
    if not (1 <= len(token) <= 64):
        return False
    return all(0x21 <= ord(ch) <= 0x7E for ch in token)


def verify_hex_storage_key(token: str) -> bool:
    if len(token) != 64:
        return False
    return all(ch in "0123456789abcdefABCDEF" for ch in token)


def format_u8_array(values: list[int]) -> str:
    if not values:
        return "{}"
    body = ", ".join(f"0x{byte:02X}u" for byte in values)
    return "{{ " + body + " }}"


def main() -> int:
    parser = argparse.ArgumentParser(description="Emit SplitMix64-XOR masked EOS GameClient header from environment.")
    parser.add_argument("--output", required=True, help="Target header path inside CMake binary directory")
    args = parser.parse_args()

    client_secret = os.environ.get("FRONTIER_EOS_CLIENT_SECRET") or os.environ.get("EOS_CLIENT_SECRET") or ""
    storage_key = os.environ.get("FRONTIER_EOS_STORAGE_KEY") or os.environ.get("EOS_ENCRYPTION_KEY") or ""

    if not verify_ascii_credential(client_secret):
        sys.stderr.write(
            "[EmbedStoreCredentials] ERROR: FRONTIER_EOS_CLIENT_SECRET must be set in build environment (1..64 printable ASCII).\n"
        )
        return 1

    if storage_key and not verify_hex_storage_key(storage_key):
        sys.stderr.write(
            "[EmbedStoreCredentials] ERROR: FRONTIER_EOS_STORAGE_KEY must be empty or exactly 64 hex characters.\n"
        )
        return 1

    secret_seed = secrets.randbits(64) | 1
    storage_seed = secrets.randbits(64) | 1
    masked_secret = encode_obfuscated_bytes(client_secret, secret_seed)
    masked_storage = encode_obfuscated_bytes(storage_key, storage_seed) if storage_key else []

    header_text = f"""#pragma once

#include <array>
#include <cstdint>

namespace Frontier::NetworkingSpace::EmbeddedCredentials
{{

inline constexpr uint64_t ClientSecretSeed = 0x{secret_seed:016X}ull;
inline constexpr std::array<uint8_t, {len(masked_secret)}u> MaskedClientSecret = {format_u8_array(masked_secret)};

inline constexpr uint64_t StorageKeySeed = 0x{storage_seed:016X}ull;
inline constexpr std::array<uint8_t, {len(masked_storage)}u> MaskedStorageKey = {format_u8_array(masked_storage)};

}} // namespace Frontier::NetworkingSpace::EmbeddedCredentials
"""

    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(header_text, encoding="utf-8")
    print(f"[EmbedStoreCredentials] Generated XOR-masked shipping header -> {output_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
