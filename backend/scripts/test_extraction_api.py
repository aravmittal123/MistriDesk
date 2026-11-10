"""Explicit, billable smoke test of the same provider adapter used by the API."""

import asyncio
import sys
from decimal import Decimal
from pathlib import Path

import httpx
from fastapi import HTTPException

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import get_settings  # noqa: E402
from app.services.extraction import extract_draft  # noqa: E402


async def main() -> int:
    settings = get_settings()
    print(f"Provider: {settings.EXTRACTION_PROVIDER}; Model: {settings.EXTRACTION_MODEL}")
    sample = (
        "Ramesh ji ka Lenovo laptop aaya hai. Fan dead hai, thermal paste change "
        "karna hai aur 512GB SSD lagani hai. Parts 3200 ke hain, labour 400 hai. "
        "Aaj shaam 7 baje tak ready karna hai."
    )
    try:
        async with httpx.AsyncClient(timeout=settings.GNANI_REQUEST_TIMEOUT) as client:
            result = await extract_draft(client, sample)
        fields = result["fields"]
        expected = {
            "customer_name": "Ramesh",
            "brand": "Lenovo",
            "parts_total": "3200",
            "labour_total": "400",
        }
        mismatch = [
            key
            for key, value in expected.items()
            if (
                Decimal(fields[key]) != Decimal(value)
                if key in {"parts_total", "labour_total"} and fields.get(key) is not None
                else str(fields.get(key)) != value
            )
        ]
        if mismatch or result["fields"]["multiple_jobs"]:
            print("FAIL: Sample extraction needs review:", ", ".join(mismatch))
            return 1
        print("PASS: Sample provider response and key fields validated")
        print("Review flags:", len(result["review_flags"]))
        return 0
    except (HTTPException, ValueError) as exc:
        print("FAIL:", exc.detail if isinstance(exc, HTTPException) else "Invalid configuration")
        return 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
