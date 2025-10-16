from minio import Minio
from backend.config import MINIO_ENDPOINT, MINIO_ACCESS_KEY, MINIO_SECRET_KEY, MINIO_SECURE, MINIO_BUCKET

minio_client = Minio(
    MINIO_ENDPOINT,
    access_key=MINIO_ACCESS_KEY,
    secret_key=MINIO_SECRET_KEY,
    secure=MINIO_SECURE,
)

# 自动创建桶
if not minio_client.bucket_exists(MINIO_BUCKET):
    minio_client.make_bucket(MINIO_BUCKET)


def upload_image(file, folder="menu-images"):
    """上传图片到 MinIO 并返回文件 URL"""
    import uuid

    file_ext = file.filename.split(".")[-1]
    file_name = f"{folder}/{uuid.uuid4()}.{file_ext}"
    file_data = file.file

    minio_client.put_object(
        MINIO_BUCKET,
        file_name,
        file_data,
        length=-1,
        part_size=10 * 1024 * 1024,
        content_type=file.content_type,
    )

    # 返回访问 URL
    url = f"http{'s' if MINIO_SECURE else ''}://{MINIO_ENDPOINT}/{MINIO_BUCKET}/{file_name}"
    return url
