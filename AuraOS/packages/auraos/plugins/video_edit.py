"""
AuraOS — Video Editing Plugin (ffmpeg-based)
=============================================

Provides free, local video editing capabilities using ffmpeg.
If ffmpeg is not installed, provides helpful installation instructions.

Skills:
  - video_trim        : Cut a video to a specific time range
  - video_merge       : Concatenate multiple videos into one
  - video_add_text    : Add text overlay to a video
  - video_resize      : Resize/change resolution of a video
  - video_to_gif      : Convert a video clip to GIF
  - video_extract_audio : Extract audio track from video
  - video_add_audio   : Add background audio to a video
"""

import os
import shutil
import subprocess
import time
import logging
from typing import Optional
from auraos.plugins.loader import agent_skill

logger = logging.getLogger("auraos.plugins.video_edit")

# Where generated/edited videos are stored
_OUTPUT_DIR = os.path.join(
    os.environ.get("USERPROFILE", os.path.expanduser("~")),
    "Desktop", "AuraOS_Videos"
)


def _is_valid_input(path: str) -> bool:
    """Check if the input is a valid URL or an existing local file."""
    if path.startswith("http://") or path.startswith("https://"):
        return True
    return os.path.exists(path)


def _ensure_output_dir() -> str:
    """Create the output directory if it doesn't exist."""
    os.makedirs(_OUTPUT_DIR, exist_ok=True)
    return _OUTPUT_DIR


def _check_ffmpeg() -> Optional[str]:
    """Check if ffmpeg is available. Returns None if found, error message if not."""
    if shutil.which("ffmpeg"):
        return None
    return (
        "ffmpeg is not installed. Install it for free:\n"
        "  • Windows: winget install ffmpeg\n"
        "  • Or download from: https://ffmpeg.org/download.html\n"
        "  • After installing, restart your terminal."
    )


def _run_ffmpeg(args: list[str]) -> tuple[bool, str]:
    """Run an ffmpeg command and return (success, output)."""
    cmd = ["ffmpeg", "-y"] + args  # -y = overwrite output
    try:
        result = subprocess.run(
            cmd, capture_output=True, text=True, timeout=120
        )
        if result.returncode == 0:
            return True, "Success"
        return False, f"ffmpeg error: {result.stderr[-500:]}"
    except subprocess.TimeoutExpired:
        return False, "ffmpeg timed out (>120s). Try a shorter video."
    except Exception as e:
        return False, f"Failed to run ffmpeg: {e}"


def _output_path(name: str) -> str:
    """Generate an output file path in the AuraOS_Videos folder."""
    _ensure_output_dir()
    return os.path.join(_OUTPUT_DIR, f"{name}_{int(time.time())}.mp4")


# ---------------------------------------------------------------------------
# Agent Skills
# ---------------------------------------------------------------------------

@agent_skill(
    name="video_trim",
    description="Trim a video file to a specific time range. Provide start and end times in HH:MM:SS format.",
)
def trim_video(input_path: str, start_time: str = "00:00:00", end_time: str = "00:00:10") -> str:
    """Trim a video to a specific time range."""
    err = _check_ffmpeg()
    if err:
        return err
    if not _is_valid_input(input_path):
        return f"Input file not found: {input_path}"

    output = _output_path("trimmed")
    success, msg = _run_ffmpeg([
        "-i", input_path,
        "-ss", start_time,
        "-to", end_time,
        "-c", "copy",
        output
    ])
    if success:
        return f"✅ Video trimmed! Saved to: {output}"
    return msg


@agent_skill(
    name="video_merge",
    description="Merge/concatenate multiple video files into one. Provide a list of file paths separated by commas.",
)
def merge_videos(input_paths: str) -> str:
    """Merge multiple videos into one. Pass paths separated by commas."""
    err = _check_ffmpeg()
    if err:
        return err

    paths = [p.strip() for p in input_paths.split(",")]
    for p in paths:
        if not _is_valid_input(p):
            return f"File not found: {p}"

    # Create a concat file for ffmpeg
    _ensure_output_dir()
    concat_file = os.path.join(_OUTPUT_DIR, "concat_list.txt")
    with open(concat_file, "w") as f:
        for p in paths:
            f.write(f"file '{p}'\n")

    output = _output_path("merged")
    success, msg = _run_ffmpeg([
        "-f", "concat", "-safe", "0",
        "-i", concat_file,
        "-c", "copy",
        output
    ])
    # Clean up concat file
    try:
        os.remove(concat_file)
    except OSError:
        pass

    if success:
        return f"✅ Videos merged! Saved to: {output}"
    return msg


@agent_skill(
    name="video_add_text",
    description="Add a text overlay to a video. Specify the text, position (top/center/bottom), font size, and color.",
)
def add_text_overlay(
    input_path: str,
    text: str,
    position: str = "bottom",
    font_size: int = 48,
    color: str = "white",
) -> str:
    """Add text overlay to a video."""
    err = _check_ffmpeg()
    if err:
        return err
    if not _is_valid_input(input_path):
        return f"Input file not found: {input_path}"

    # Map position to ffmpeg drawtext coordinates
    pos_map = {
        "top": "x=(w-text_w)/2:y=50",
        "center": "x=(w-text_w)/2:y=(h-text_h)/2",
        "bottom": "x=(w-text_w)/2:y=h-text_h-50",
    }
    pos_expr = pos_map.get(position.lower(), pos_map["bottom"])

    output = _output_path("text_overlay")
    success, msg = _run_ffmpeg([
        "-i", input_path,
        "-vf", f"drawtext=text='{text}':fontsize={font_size}:fontcolor={color}:{pos_expr}",
        "-codec:a", "copy",
        output
    ])
    if success:
        return f"✅ Text overlay added! Saved to: {output}"
    return msg


@agent_skill(
    name="video_resize",
    description="Resize a video to a new resolution. Examples: 1280x720, 1920x1080, 640x480.",
)
def resize_video(input_path: str, resolution: str = "1280x720") -> str:
    """Resize a video to a specific resolution."""
    err = _check_ffmpeg()
    if err:
        return err
    if not _is_valid_input(input_path):
        return f"Input file not found: {input_path}"

    output = _output_path("resized")
    success, msg = _run_ffmpeg([
        "-i", input_path,
        "-vf", f"scale={resolution.replace('x', ':')}",
        "-c:a", "copy",
        output
    ])
    if success:
        return f"✅ Video resized to {resolution}! Saved to: {output}"
    return msg


@agent_skill(
    name="video_to_gif",
    description="Convert a video (or portion of it) into a GIF. Optionally specify start time and duration.",
)
def video_to_gif(
    input_path: str,
    start_time: str = "00:00:00",
    duration: str = "5",
    width: int = 480,
) -> str:
    """Convert video to GIF."""
    err = _check_ffmpeg()
    if err:
        return err
    if not _is_valid_input(input_path):
        return f"Input file not found: {input_path}"

    _ensure_output_dir()
    output = os.path.join(_OUTPUT_DIR, f"clip_{int(time.time())}.gif")
    success, msg = _run_ffmpeg([
        "-i", input_path,
        "-ss", start_time,
        "-t", duration,
        "-vf", f"fps=15,scale={width}:-1:flags=lanczos",
        output
    ])
    if success:
        return f"✅ GIF created! Saved to: {output}"
    return msg


@agent_skill(
    name="video_extract_audio",
    description="Extract the audio track from a video file and save it as MP3.",
)
def extract_audio(input_path: str) -> str:
    """Extract audio from video."""
    err = _check_ffmpeg()
    if err:
        return err
    if not _is_valid_input(input_path):
        return f"Input file not found: {input_path}"

    _ensure_output_dir()
    output = os.path.join(_OUTPUT_DIR, f"audio_{int(time.time())}.mp3")
    success, msg = _run_ffmpeg([
        "-i", input_path,
        "-vn", "-acodec", "libmp3lame", "-q:a", "2",
        output
    ])
    if success:
        return f"✅ Audio extracted! Saved to: {output}"
    return msg


@agent_skill(
    name="video_add_audio",
    description="Add background audio/music to a video. The audio will be mixed with existing audio if present.",
)
def add_audio(input_video: str, input_audio: str, volume: float = 0.5) -> str:
    """Add background audio to a video."""
    err = _check_ffmpeg()
    if err:
        return err
    if not _is_valid_input(input_video):
        return f"Video not found: {input_video}"
    if not _is_valid_input(input_audio):
        return f"Audio not found: {input_audio}"

    output = _output_path("with_audio")
    success, msg = _run_ffmpeg([
        "-i", input_video,
        "-i", input_audio,
        "-filter_complex",
        f"[1:a]volume={volume}[bg];[0:a][bg]amix=inputs=2:duration=first[out]",
        "-map", "0:v", "-map", "[out]",
        "-c:v", "copy", "-shortest",
        output
    ])
    if success:
        return f"✅ Audio added! Saved to: {output}"
    return msg
