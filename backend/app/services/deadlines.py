"""Conservative calendar parsing: uncertain expressions never acquire invented times."""

import re
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo


def normalize_deadline(
    text, reference, timezone, opening=None, closing=None, working_days=None, holidays=None
):
    result = {
        "original_text": text,
        "normalized_at": None,
        "requires_confirmation": True,
        "ambiguity_reason": None,
        "outside_working_hours": None,
    }
    if not text:
        result["ambiguity_reason"] = "No deadline stated"
        return result
    zone = ZoneInfo(timezone)
    now = reference.astimezone(zone)
    lower = text.casefold()
    if re.search(r"\b(?:parso|parson)\b|परसों|परसो", lower):
        result["ambiguity_reason"] = (
            "Parso can mean two days before or after; confirm date and time"
        )
        return result
    day = None
    has_today = bool(re.search(r"\b(?:aaj|today)\b|आज", lower))
    has_tomorrow = bool(re.search(r"\b(?:kal|tomorrow)\b|कल", lower))
    if has_today and has_tomorrow:
        result["ambiguity_reason"] = "Multiple dates stated; confirm the final deadline"
        return result
    if has_today:
        day = now.date()
    elif has_tomorrow:
        day = now.date() + timedelta(days=1)
    elif match := re.search(r"\b(\d{1,2})\s*(?:din|दिन|days?)\s*(?:mein|me|में|from now)?\b", lower):
        day = now.date() + timedelta(days=int(match.group(1)))
    else:
        weekdays = {
            "monday": 0,
            "tuesday": 1,
            "wednesday": 2,
            "thursday": 3,
            "friday": 4,
            "saturday": 5,
            "sunday": 6,
        }
        matches = [name for name in weekdays if re.search(rf"\b{name}\b", lower)]
        if len(matches) == 1 and "next" not in lower:
            delta = (weekdays[matches[0]] - now.weekday()) % 7
            if delta == 0:
                result["ambiguity_reason"] = "Weekday could mean today or next week; confirm date"
                return result
            day = now.date() + timedelta(days=delta)
    if day is None:
        result["ambiguity_reason"] = "Date is ambiguous or unsupported; confirm date and time"
        return result
    times = list(
        re.finditer(
            r"(?<!\d)(\d{1,2})(?::([0-5]\d))?\s*(am|pm|baje|बजे)(?![\w\u0900-\u097f])",
            lower,
        )
    )
    if len(times) > 1:
        result["ambiguity_reason"] = "Multiple clock times stated; confirm the final time"
        return result
    if not times:
        result["ambiguity_reason"] = "No explicit clock time; confirm time"
        return result
    m = times[0]
    hour, minute = int(m.group(1)), int(m.group(2) or 0)
    marker = m.group(3)
    if marker in ("baje", "बजे"):
        if re.search(r"\b(?:shaam|evening|raat)\b|शाम|रात", lower):
            marker = "pm"
        elif re.search(r"\b(?:dopahar|afternoon)\b|दोपहर", lower):
            marker = "pm"
        elif re.search(r"\b(?:subah|morning)\b|सुबह", lower):
            marker = "am"
        else:
            result["ambiguity_reason"] = "AM or PM is unspecified; confirm time"
            return result
    if hour < 1 or hour > 12:
        result["ambiguity_reason"] = "Invalid clock time"
        return result
    hour = hour % 12 + (12 if marker == "pm" else 0)
    local = datetime(day.year, day.month, day.day, hour, minute, tzinfo=zone)
    if local.fold == 0 and local.utcoffset() != local.replace(fold=1).utcoffset():
        result["ambiguity_reason"] = "Local time is affected by a timezone transition; confirm time"
        return result
    if local.astimezone(UTC).astimezone(zone).replace(tzinfo=None) != local.replace(tzinfo=None):
        result["ambiguity_reason"] = "Local time does not exist in this timezone"
        return result
    result["normalized_at"] = local.isoformat()
    result["outside_working_hours"] = bool(
        (opening and closing and not opening <= local.time() <= closing)
        or (working_days is not None and day.weekday() not in working_days)
        or (holidays is not None and day.isoformat() in holidays)
    )
    if local < now:
        result["ambiguity_reason"] = "Deadline is in the past; confirm date"
    elif result["outside_working_hours"]:
        result["ambiguity_reason"] = "Deadline is outside workshop opening hours; confirm"
    return result
