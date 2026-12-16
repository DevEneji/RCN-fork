"""Parse SRT / WebVTT caption files (as exported from YouTube Studio) into segments."""
import re

_TIMESTAMP = re.compile(r"^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$")
_TAGS = re.compile(r"<[^>]+>")


class CaptionParseError(ValueError):
    pass


def _seconds(value: str) -> float:
    match = _TIMESTAMP.match(value.strip())
    if not match:
        raise CaptionParseError(f"Invalid timestamp: {value!r}")
    hours, minutes, seconds, millis = match.groups()
    return int(hours or 0) * 3600 + int(minutes) * 60 + int(seconds) + int(millis.ljust(3, "0")) / 1000


def parse_captions(content: str) -> list[dict]:
    """Return [{"start", "end", "text"}] from SRT or VTT text. Raises CaptionParseError."""
    content = content.lstrip("\ufeff").replace("\r\n", "\n").replace("\r", "\n")
    segments: list[dict] = []
    for block in re.split(r"\n\s*\n", content.strip()):
        lines = [line for line in block.split("\n") if line.strip()]
        timing = next((i for i, line in enumerate(lines) if "-->" in line), None)
        if timing is None:  # WEBVTT header, NOTE/STYLE blocks, etc.
            continue
        start_raw, end_raw = lines[timing].split("-->", 1)
        start = _seconds(start_raw.split()[0])
        end = _seconds(end_raw.split()[0])  # ignore VTT cue settings after the end time
        text = " ".join(_TAGS.sub("", line).strip() for line in lines[timing + 1:]).strip()
        if text and (not segments or segments[-1]["text"] != text):
            segments.append({"start": start, "end": end, "text": text})
    if not segments:
        raise CaptionParseError("No caption cues found in the supplied content.")
    return segments
