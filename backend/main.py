
import os
import re
import glob
import uuid
import shutil
import tempfile
from pathlib import Path
from urllib.parse import urlparse

import yt_dlp
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

app = FastAPI(title="XJourney API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv(
        "FRONTEND_URL", "*"
    ).split(","),
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

JOBS = {}
STORAGE = Path(tempfile.gettempdir()) / "xjourney"
STORAGE.mkdir(exist_ok=True)

class ExtractRequest(BaseModel):
    url: str

def validate_url(url):
    parsed = urlparse(url.strip())

    if parsed.scheme != "https":
        raise HTTPException(400, "Use an HTTPS X post URL.")

    if parsed.hostname not in (
        "x.com",
        "www.x.com",
        "twitter.com",
        "www.twitter.com",
    ):
        raise HTTPException(400, "Only X/Twitter URLs are supported.")

    if not re.search(r"/status/\d+", parsed.path):
        raise HTTPException(400, "Please provide a valid post URL.")

    return url.strip()

def clean_caption(caption):
    caption = re.sub(r"(?<!\w)#[\w]+", "", caption or "")
    caption = re.sub(r"\s+", " ", caption)
    caption = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "", caption)
    caption = caption.strip(" ._-")
    return caption[:100] or "X_media"

def get_date(info):
    value = info.get("upload_date") or ""

    if re.fullmatch(r"\d{8}", value):
        return f"{value[:4]}-{value[4:6]}-{value[6:8]}"

    timestamp = info.get("timestamp")
    if timestamp:
        from datetime import datetime, timezone
        return datetime.fromtimestamp(
            timestamp, timezone.utc
        ).strftime("%Y-%m-%d")

    return "unknown-date"

def get_entries(info):
    entries = info.get("entries")

    if entries:
        return [item for item in entries if item]

    return [info]

def get_downloaded_path(item, job_dir):
    requested = item.get("requested_downloads") or []

    for download in requested:
        path = download.get("filepath")
        if path and Path(path).is_file():
            return Path(path)

    path = item.get("_filename")
    if path and Path(path).is_file():
        return Path(path)

    item_id = str(item.get("id", ""))

    matches = list(job_dir.glob(f"{item_id}.*"))
    return matches[0] if matches else None

def media_type(path):
    if path.suffix.lower() in (
        ".mp4", ".webm", ".mov", ".mkv", ".m4v"
    ):
        return "video"

    if path.suffix.lower() in (
        ".jpg", ".jpeg", ".png", ".webp", ".gif"
    ):
        return "photo"

    return None

@app.get("/")
def home():
    return {"message": "XJourney API is running!"}

@app.get("/health")
def health():
    return {"status": "healthy"}

@app.post("/api/extract")
def extract(request: ExtractRequest):
    url = validate_url(request.url)

    job_id = uuid.uuid4().hex
    job_dir = STORAGE / job_id
    job_dir.mkdir(parents=True)

    options = {
        "outtmpl": str(job_dir / "%(id)s.%(ext)s"),
        "format": "best",
        "quiet": True,
        "no_warnings": True,
        "noplaylist": False,
        "ignoreerrors": True,
        "socket_timeout": 30,
        "retries": 2,
        "max_filesize": 100 * 1024 * 1024,
    }

    try:
        with yt_dlp.YoutubeDL(options) as downloader:
            info = downloader.extract_info(
                url, download=True
            )

        if not info:
            raise ValueError("No media was found.")

        entries = get_entries(info)
        username = (
            info.get("uploader_id")
            or info.get("uploader")
            or info.get("channel")
            or "unknown"
        )

        username = re.sub(
            r"[^a-zA-Z0-9_.-]", "", username
        )[:50] or "unknown"

        caption = clean_caption(
            info.get("description")
            or info.get("title")
            or ""
        )

        date_posted = get_date(info)
        media = []

        for index, item in enumerate(entries, start=1):
            path = get_downloaded_path(item, job_dir)

            if not path or not path.is_file():
                continue

            kind = media_type(path)

            if not kind:
                continue

            filename = (
                f"{username}_{date_posted}_"
                f"{caption}_{index:02d}{path.suffix.lower()}"
            )

            media_url = (
                f"/api/media/{job_id}/{path.name}"
            )

            media.append({
                "id": str(index),
                "type": kind,
                "filename": filename,
                "preview_url": media_url,
                "download_url": (
                    f"{media_url}?download=true"
                ),
            })

        if not media:
            raise ValueError(
                "No downloadable photos or videos were found."
            )

        JOBS[job_id] = {
            "directory": job_dir,
            "files": {
                path.name for path in job_dir.iterdir()
                if path.is_file()
            },
        }

        return {
            "job_id": job_id,
            "username": username,
            "date_posted": date_posted,
            "caption": caption,
            "media": media,
        }

    except Exception as error:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(
            status_code=422,
            detail=f"Could not extract this post: {str(error)[:300]}"
        )

@app.get("/api/media/{job_id}/{filename}")
def serve_media(
    job_id: str,
    filename: str,
    download: bool = False
):
    job = JOBS.get(job_id)

    if not job:
        raise HTTPException(404, "Media session not found.")

    if filename not in job["files"]:
        raise HTTPException(404, "Media file not found.")

    path = job["directory"] / filename

    if not path.is_file():
        raise HTTPException(404, "Media file expired.")

    return FileResponse(
        path,
        filename=filename if download else None,
        media_type="application/octet-stream"
        if download else None,
        content_disposition_type="attachment"
        if download else "inline",
    )
