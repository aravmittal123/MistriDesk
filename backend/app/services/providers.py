"""Bounded provider adapters. No provider call can write application records."""

import io
import json
import math
import wave
from pathlib import PurePath

import httpx
import mutagen
from fastapi import HTTPException
from starlette.concurrency import run_in_threadpool

from app.core.config import get_settings
from app.services.extraction import extract_draft as extract_draft


async def provider_request(client: httpx.AsyncClient, url: str, max_bytes=2_000_000, **kwargs):
    try:
        async with client.stream("POST", url, **kwargs) as response:
            if response.status_code in (401, 403):
                raise HTTPException(503, "Speech provider rejected the API key or account access")
            if response.status_code == 429:
                raise HTTPException(503, "Provider busy; retry later")
            if response.status_code >= 400:
                raise HTTPException(502, "Provider rejected the request")
            content = bytearray()
            async for chunk in response.aiter_bytes():
                content.extend(chunk)
                if len(content) > max_bytes:
                    raise HTTPException(502, "Provider response exceeds limit")
            return bytes(content)
    except httpx.TimeoutException as exc:
        raise HTTPException(504, "Provider timed out; retry manually") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(502, "Provider unavailable") from exc


def audio_duration(data: bytes, suffix: str):
    try:
        if suffix == ".wav":
            with wave.open(io.BytesIO(data)) as audio:
                duration = audio.getnframes() / audio.getframerate()
                if audio.getnchannels() not in (1, 2) or audio.getsampwidth() not in (1, 2, 3, 4):
                    raise ValueError("Unsupported WAV")
        else:
            audio = mutagen.File(io.BytesIO(data))
            if not audio:
                raise ValueError("Unknown audio")
            duration = audio.info.length
        if not math.isfinite(duration) or duration <= 0:
            raise ValueError("Invalid duration")
        return duration
    except Exception as exc:
        raise HTTPException(
            415, "Audio could not be validated; upload WAV, MP3, OGG, FLAC or M4A"
        ) from exc


async def transcribe_audio(client, upload):
    settings = get_settings()
    filename = upload.filename or ""
    if any(c in filename for c in ("/", "\\", "\x00")):
        raise HTTPException(415, "Invalid audio filename")
    suffix = PurePath(filename).suffix.lower()
    formats = {
        ".wav": "audio/wav",
        ".mp3": "audio/mpeg",
        ".ogg": "audio/ogg",
        ".flac": "audio/flac",
        ".m4a": "audio/mp4",
    }
    if suffix not in formats:
        raise HTTPException(415, "Upload WAV, MP3, OGG, FLAC or M4A audio")
    data = await upload.read(settings.MAX_AUDIO_SIZE_MB * 1024 * 1024 + 1)
    if len(data) > settings.MAX_AUDIO_SIZE_MB * 1024 * 1024:
        raise HTTPException(413, "Audio exceeds size limit")
    duration = await run_in_threadpool(audio_duration, data, suffix)
    if duration > min(30, settings.MAX_AUDIO_DURATION_SECONDS):
        raise HTTPException(413, "Audio exceeds duration limit")
    if not settings.GNANI_API_KEY:
        raise HTTPException(503, "Gnani speech recognition is not configured; use manual entry")
    raw = await provider_request(
        client,
        settings.GNANI_STT_URL,
        headers={"X-API-Key-ID": settings.GNANI_API_KEY.get_secret_value()},
        files={"audio_file": ("recording" + suffix, data, formats[suffix])},
        data={"model": "prisma-v3.0", "language_code": "hi-IN,en-IN", "format": "transcribe"},
    )
    try:
        body = json.loads(raw)
        transcript = body["transcript"]
        if (
            body.get("success") is not True
            or not isinstance(transcript, str)
            or len(transcript) > 12000
        ):
            raise ValueError("Invalid transcription")
    except (ValueError, KeyError, TypeError) as exc:
        raise HTTPException(502, "Provider returned invalid transcription") from exc
    return {
        "transcript": transcript,
        "provider": "gnani-prisma",
        "requires_confirmation": True,
        "warnings": ["Transcript truncated; record a shorter clip"]
        if body.get("truncated")
        else [],
    }


async def synthesize(client, text):
    settings = get_settings()
    if not settings.GNANI_API_KEY or not settings.GNANI_TTS_VOICE:
        raise HTTPException(503, "Gnani speech generation is not configured")
    data = await provider_request(
        client,
        settings.GNANI_TTS_URL,
        max_bytes=10_000_000,
        headers={"X-API-Key-ID": settings.GNANI_API_KEY.get_secret_value()},
        json={
            "text": text,
            "model": settings.GNANI_TTS_MODEL,
            "voice": settings.GNANI_TTS_VOICE,
            "language": "en-IN",
            "audio_config": {
                "encoding": "linear_pcm",
                "container": "wav",
                "num_channels": 1,
                "sample_rate": 24000,
                "sample_width": 2,
            },
        },
    )
    try:
        await run_in_threadpool(audio_duration, data, ".wav")
    except HTTPException as exc:
        raise HTTPException(502, "Provider returned invalid speech audio") from exc
    return data
