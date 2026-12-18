"""Install the pinned Windows x64 FFmpeg build locally. No admin rights needed."""
from pathlib import Path
import hashlib
import json
import os
import platform
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]
WHEEL = "imageio_ffmpeg-0.6.0-py3-none-win_amd64.whl"
DIGEST = "02fa47c83703c37df6bfe4896aab339013f62bf02c5ebf2dce6da56af04ffc0a"
BIN = ROOT / ".local" / "ffmpeg" / "ffmpeg.exe"


def verify(binary):
    args = [str(binary), "-nostdin", "-v", "error", "-f", "lavfi", "-i",
            "color=c=blue:s=160x90:r=10", "-f", "lavfi", "-i",
            "anullsrc=r=44100:cl=stereo", "-t", "0.5", "-vf",
            "scale=320:180,crop=160:180", "-c:v", "libx264", "-c:a", "aac",
            "-pix_fmt", "yuv420p", "-y"]
    with tempfile.TemporaryDirectory() as folder:
        output = Path(folder) / "sample.mp4"
        subprocess.run(args + [str(output)], timeout=25, check=True)
        subprocess.run([str(binary), "-v", "error", "-xerror", "-i", str(output),
                        "-f", "null", "-"], timeout=25, check=True)
        print(f"Encode and decode passed ({output.stat().st_size} bytes)")


def install():
    if BIN.is_file() and len(sys.argv) == 1:
        return verify(BIN)
    if len(sys.argv) == 1 and shutil.which("ffmpeg"):
        return verify(shutil.which("ffmpeg"))
    if sys.platform != "win32" or platform.machine().lower() not in ("amd64", "x86_64"):
        raise ValueError("Install FFmpeg with libx264 and AAC on PATH for this platform.")
    BIN.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=BIN.parent) as tmp:
        if len(sys.argv) == 2:
            archive = Path(sys.argv[1])
        else:
            with urllib.request.urlopen("https://pypi.org/pypi/imageio-ffmpeg/0.6.0/json", timeout=25) as response:
                info = json.load(response)
            url = next(x["url"] for x in info["urls"] if x["filename"] == WHEEL)
            if not url.startswith("https://files.pythonhosted.org/"):
                raise ValueError("Unexpected download host")
            archive = Path(tmp) / WHEEL
            with urllib.request.urlopen(url, timeout=90) as response, archive.open("wb") as out:
                shutil.copyfileobj(response, out)
        if hashlib.sha256(archive.read_bytes()).hexdigest() != DIGEST:
            raise ValueError("Incorrect wheel checksum. No executable installed.")
        binary = Path(tmp) / "ffmpeg.exe"
        with zipfile.ZipFile(archive) as source:
            names = [x for x in source.namelist() if x.startswith("imageio_ffmpeg/binaries/ffmpeg") and x.endswith(".exe")]
            if len(names) != 1:
                raise ValueError("Unexpected binary layout")
            with source.open(names[0]) as stream, binary.open("wb") as out:
                shutil.copyfileobj(stream, out)
        verify(binary)
        os.replace(binary, BIN)
        print("Installed", BIN)


if __name__ == "__main__":
    try:
        install()
    except Exception as exc:
        sys.exit(f"FFmpeg setup failed ({exc}). For offline setup pass the path to {WHEEL}.")

