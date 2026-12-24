MAX_QR_IMAGE_BYTES = 2 * 1024 * 1024


def read_qr_image(upload):
    if not upload or upload.size <= 0:
        raise ValueError("Choose a QR image to upload.")
    if upload.size > MAX_QR_IMAGE_BYTES:
        raise ValueError("QR images must be 2 MiB or smaller.")
    data = upload.read()
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        content_type = "image/png"
    elif data.startswith(b"\xff\xd8\xff"):
        content_type = "image/jpeg"
    elif len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        content_type = "image/webp"
    else:
        raise ValueError("Upload a PNG, JPEG, or WebP QR image.")
    return data, content_type
