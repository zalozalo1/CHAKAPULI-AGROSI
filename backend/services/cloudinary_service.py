import asyncio
from dataclasses import dataclass

from config.config import CLOUDINARY_UPLOAD_FOLDER, CLOUDINARY_URL


@dataclass(frozen=True)
class CloudinaryUploadResult:
    secure_url: str
    public_id: str


class CloudinaryConfigError(RuntimeError):
    """Raised when image upload is requested without Cloudinary configuration."""


class CloudinaryUploadError(RuntimeError):
    def __init__(self, detail: str, status_code: int = 502):
        super().__init__(detail)
        self.detail = detail
        self.status_code = status_code


def _require_cloudinary():
    if not CLOUDINARY_URL:
        raise CloudinaryConfigError("CLOUDINARY_URL is not configured.")
    try:
        import cloudinary
        import cloudinary.uploader
    except ImportError as exc:  # pragma: no cover - depends on installed package
        raise CloudinaryConfigError("cloudinary package is not installed.") from exc

    cloudinary.config(secure=True)
    return cloudinary.uploader


def _folder_for(user_id: str, session_id: str) -> str:
    base = CLOUDINARY_UPLOAD_FOLDER or "agrosi"
    return f"{base}/chat/{user_id}/{session_id}"


def _discussion_folder_for(user_id: str) -> str:
    base = CLOUDINARY_UPLOAD_FOLDER or "agrosi"
    return f"{base}/discussions/{user_id}"


def _profile_folder_for(user_id: str) -> str:
    base = CLOUDINARY_UPLOAD_FOLDER or "agrosi"
    return f"{base}/profiles/{user_id}"


async def _upload_image(file_path: str, folder: str) -> CloudinaryUploadResult:
    uploader = _require_cloudinary()

    def upload() -> dict:
        return uploader.upload(
            file_path,
            folder=folder,
            resource_type="image",
            overwrite=False,
            unique_filename=True,
            use_filename=False,
        )

    try:
        result = await asyncio.to_thread(upload)
    except Exception as exc:  # noqa: BLE001 - normalize provider errors for the API layer
        message = str(exc).lower()
        if "missing permissions" in message or "notallowed" in exc.__class__.__name__.lower():
            raise CloudinaryUploadError(
                "Cloudinary credentials cannot upload images. Use an API key/secret with upload create permission.",
                status_code=403,
            ) from exc
        if "invalid signature" in message or "api key" in message or "unknown api key" in message:
            raise CloudinaryUploadError(
                "Cloudinary upload credentials are invalid. Check CLOUDINARY_URL.",
                status_code=500,
            ) from exc
        raise CloudinaryUploadError(
            "Cloudinary upload failed. Check upload credentials, permissions, and account limits.",
            status_code=502,
        ) from exc
    secure_url = result.get("secure_url")
    public_id = result.get("public_id")
    if not secure_url or not public_id:
        raise RuntimeError("Cloudinary upload did not return secure_url and public_id.")
    return CloudinaryUploadResult(secure_url=secure_url, public_id=public_id)


async def upload_chat_image(file_path: str, user_id: str, session_id: str) -> CloudinaryUploadResult:
    return await _upload_image(file_path, _folder_for(user_id, session_id))


async def upload_discussion_image(file_path: str, user_id: str) -> CloudinaryUploadResult:
    return await _upload_image(file_path, _discussion_folder_for(user_id))


async def upload_profile_image(file_path: str, user_id: str) -> CloudinaryUploadResult:
    return await _upload_image(file_path, _profile_folder_for(user_id))


async def destroy_chat_image(public_id: str) -> bool:
    try:
        uploader = _require_cloudinary()
    except CloudinaryConfigError:
        return False

    def destroy() -> dict:
        return uploader.destroy(public_id, resource_type="image")

    try:
        result = await asyncio.to_thread(destroy)
    except Exception:  # noqa: BLE001 - delete-session should not fail on media cleanup
        return False
    return result.get("result") in {"ok", "not found"}
