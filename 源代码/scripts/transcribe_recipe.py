"""Offline speech-only recipe transcription. No video frames or remote APIs.

Install faster-whisper separately and supply a local multilingual CTranslate2
model directory, e.g. a downloaded faster-whisper-tiny model.
python scripts/transcribe_recipe.py av22017190.mp4 BV1HD4y1A7ke.mp4 --model ./models/whisper-tiny
Import the UTF-8 files in the maintenance page /index.html#/pages/lesson-import. Existing sidecars take priority.
"""
import argparse
from pathlib import Path


def sidecar(media):
    for base in (media, media.with_suffix("")):
        for suffix in (".txt", ".srt", ".vtt"):
            path = base.with_name(base.name + suffix)
            if path.is_file() and path.stat().st_size:
                return path
    return None


def transcribe(model, media):
    from faster_whisper.audio import decode_audio
    audio = decode_audio(str(media), sampling_rate=16000)
    segments, _ = model.transcribe(audio, language="zh", beam_size=1,
                                   vad_filter=True, condition_on_previous_text=False)
    lines = [s.text.strip() for s in segments if s.text.strip()]
    if not lines:
        raise ValueError("No speech detected")
    target = media.with_name(media.name + ".txt")
    with target.open("x", encoding="utf-8") as output:
        output.write("\n".join(lines) + "\n")
    return target


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("media", nargs="+", type=Path)
    parser.add_argument("--model", type=Path)
    args = parser.parse_args()
    model = None
    failed = 0
    for media in args.media:
        try:
            if not media.is_file():
                raise FileNotFoundError(media)
            cached = sidecar(media)
            if cached:
                print("Reuse:", cached)
                continue
            if model is None:
                if not args.model or not (args.model / "model.bin").is_file():
                    raise ValueError("Provide --model with a local model.bin directory")
                from faster_whisper import WhisperModel
                model = WhisperModel(str(args.model), device="cpu", compute_type="int8",
                                     local_files_only=True)
            print("Created:", transcribe(model, media))
        except Exception as exc:
            print(f"Failed: {media}: {exc}")
            failed += 1
    return int(bool(failed))


if __name__ == "__main__":
    raise SystemExit(main())
