from abc import ABC, abstractmethod
import hashlib
import os
from pathlib import Path
import secrets
import struct
from typing import BinaryIO, Iterator, Tuple
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from .config import settings

MAGIC = b"SVLT1"
CHUNK_SIZE = 1024 * 1024  # 1 MB plaintext chunk size
GCM_TAG_SIZE = 16
HEADER_FORMAT = "<5sI12sQ"  # magic(5), chunk_size(4), base_nonce(12), plain_size(8)
HEADER_SIZE = struct.calcsize(HEADER_FORMAT)


def _derive_storage_key() -> bytes:
    """Derive a 256-bit AES-GCM key from VAULT_SECRET_KEY."""
    return hashlib.sha256(
        f"vault-file-encryption:{settings.vault_secret_key}".encode("utf-8")
    ).digest()


def _chunk_nonce(base_nonce: bytes, chunk_index: int) -> bytes:
    index_bytes = chunk_index.to_bytes(12, "big")
    return bytes(a ^ b for a, b in zip(base_nonce, index_bytes))


class StorageBackend(ABC):
    """Abstract private storage interface for local or cloud object storage."""

    @abstractmethod
    def save_stream(self, storage_key: str, stream: BinaryIO) -> Tuple[int, str]:
        """Save binary stream under storage_key. Returns (plain_size_bytes, sha256_hex)."""

    @abstractmethod
    def save_bytes(self, storage_key: str, data: bytes) -> Tuple[int, str]:
        """Save bytes under storage_key. Returns (plain_size_bytes, sha256_hex)."""

    @abstractmethod
    def read_bytes(self, storage_key: str) -> bytes:
        """Read entire decrypted object into memory."""

    @abstractmethod
    def stream_range(
        self, storage_key: str, start: int = 0, end: int | None = None
    ) -> Tuple[Iterator[bytes], int]:
        """Stream decrypted bytes from start..end inclusive. Returns (iterator, total_plain_size)."""

    @abstractmethod
    def get_plain_size(self, storage_key: str) -> int:
        """Return plaintext byte size of stored object."""

    @abstractmethod
    def delete(self, storage_key: str) -> None:
        """Permanently delete stored object."""

    @abstractmethod
    def exists(self, storage_key: str) -> bool:
        """Check whether stored object exists."""


class LocalEncryptedStorage(StorageBackend):
    """
    Private local filesystem storage with chunked AES-256-GCM encryption at rest.
    Files are stored as opaque UUID keys in a non-public directory and never
    exposed directly via static routes.
    """

    def __init__(self, root_dir: Path) -> None:
        self.root_dir = root_dir.resolve()
        self.root_dir.mkdir(parents=True, exist_ok=True)
        self._aesgcm = AESGCM(_derive_storage_key())

    def _safe_path(self, storage_key: str) -> Path:
        # Enforce strict single-segment or safe relative key without traversal
        clean = storage_key.replace("\\", "/").lstrip("/")
        if ".." in clean or "/" in clean or not clean:
            raise ValueError("Invalid storage key")
        target = (self.root_dir / f"{clean}.vault").resolve()
        if target.parent != self.root_dir:
            raise ValueError("Storage path traversal blocked")
        return target

    def save_stream(self, storage_key: str, stream: BinaryIO) -> Tuple[int, str]:
        target = self._safe_path(storage_key)
        tmp_target = target.with_suffix(".tmp")
        base_nonce = secrets.token_bytes(12)
        hasher = hashlib.sha256()
        total_plain = 0
        chunk_index = 0

        try:
            with open(tmp_target, "wb") as out:
                # Reserve header space
                out.write(b"\x00" * HEADER_SIZE)
                while True:
                    chunk = stream.read(CHUNK_SIZE)
                    if not chunk:
                        break
                    hasher.update(chunk)
                    total_plain += len(chunk)
                    nonce = _chunk_nonce(base_nonce, chunk_index)
                    aad = f"{storage_key}:{chunk_index}".encode("utf-8")
                    encrypted = self._aesgcm.encrypt(nonce, chunk, aad)
                    out.write(encrypted)
                    chunk_index += 1

                # Handle empty 0-byte file cleanly
                if total_plain == 0:
                    nonce = _chunk_nonce(base_nonce, 0)
                    aad = f"{storage_key}:0".encode("utf-8")
                    encrypted = self._aesgcm.encrypt(nonce, b"", aad)
                    out.write(encrypted)

                out.seek(0)
                header = struct.pack(
                    HEADER_FORMAT, MAGIC, CHUNK_SIZE, base_nonce, total_plain
                )
                out.write(header)

            os.replace(tmp_target, target)
            return total_plain, hasher.hexdigest()
        except Exception:
            if tmp_target.exists():
                tmp_target.unlink(missing_ok=True)
            raise

    def save_bytes(self, storage_key: str, data: bytes) -> Tuple[int, str]:
        import io

        return self.save_stream(storage_key, io.BytesIO(data))

    def _read_header(self, f: BinaryIO) -> Tuple[int, bytes, int]:
        header = f.read(HEADER_SIZE)
        if len(header) != HEADER_SIZE:
            raise ValueError("Corrupted vault object header")
        magic, chunk_size, base_nonce, plain_size = struct.unpack(HEADER_FORMAT, header)
        if magic != MAGIC:
            raise ValueError("Invalid vault object format")
        return chunk_size, base_nonce, plain_size

    def get_plain_size(self, storage_key: str) -> int:
        target = self._safe_path(storage_key)
        with open(target, "rb") as f:
            _, _, plain_size = self._read_header(f)
            return plain_size

    def read_bytes(self, storage_key: str) -> bytes:
        iterator, _ = self.stream_range(storage_key, 0, None)
        return b"".join(iterator)

    def stream_range(
        self, storage_key: str, start: int = 0, end: int | None = None
    ) -> Tuple[Iterator[bytes], int]:
        target = self._safe_path(storage_key)
        with open(target, "rb") as f:
            chunk_size, base_nonce, plain_size = self._read_header(f)

        if plain_size == 0:
            return iter([b""]), 0

        if start < 0:
            start = 0
        if end is None or end >= plain_size:
            end = plain_size - 1
        if start > end or start >= plain_size:
            return iter([]), plain_size

        def _generator() -> Iterator[bytes]:
            enc_chunk_stride = chunk_size + GCM_TAG_SIZE
            first_chunk = start // chunk_size
            last_chunk = end // chunk_size

            with open(target, "rb") as f:
                f.seek(HEADER_SIZE + first_chunk * enc_chunk_stride)
                for idx in range(first_chunk, last_chunk + 1):
                    # Last encrypted chunk may be shorter than enc_chunk_stride
                    remaining_plain = plain_size - (idx * chunk_size)
                    expected_plain_len = min(chunk_size, remaining_plain)
                    enc_len = expected_plain_len + GCM_TAG_SIZE
                    ciphertext = f.read(enc_len)
                    if len(ciphertext) != enc_len:
                        raise ValueError("Unexpected EOF while decrypting vault object")

                    nonce = _chunk_nonce(base_nonce, idx)
                    aad = f"{storage_key}:{idx}".encode("utf-8")
                    plaintext = self._aesgcm.decrypt(nonce, ciphertext, aad)

                    slice_start = (start - idx * chunk_size) if idx == first_chunk else 0
                    slice_end = (
                        (end - idx * chunk_size + 1)
                        if idx == last_chunk
                        else len(plaintext)
                    )
                    yield plaintext[slice_start:slice_end]

        return _generator(), plain_size

    def delete(self, storage_key: str) -> None:
        target = self._safe_path(storage_key)
        if target.exists():
            target.unlink()

    def exists(self, storage_key: str) -> bool:
        target = self._safe_path(storage_key)
        return target.exists()


class S3ReadyStoragePlaceholder(StorageBackend):
    """
    Cloud storage adapter stub (AWS S3 / Cloudflare R2 / GCS).
    Swap STORAGE_BACKEND=s3_ready and implement with boto3 + server-side KMS/AES
    without changing any router or database logic.
    """

    def __init__(self) -> None:
        raise NotImplementedError(
            "Cloud S3 backend is ready for boto3 integration; use STORAGE_BACKEND=local for local deployment."
        )

    def save_stream(self, storage_key: str, stream: BinaryIO) -> Tuple[int, str]:
        raise NotImplementedError

    def save_bytes(self, storage_key: str, data: bytes) -> Tuple[int, str]:
        raise NotImplementedError

    def read_bytes(self, storage_key: str) -> bytes:
        raise NotImplementedError

    def stream_range(
        self, storage_key: str, start: int = 0, end: int | None = None
    ) -> Tuple[Iterator[bytes], int]:
        raise NotImplementedError

    def get_plain_size(self, storage_key: str) -> int:
        raise NotImplementedError

    def delete(self, storage_key: str) -> None:
        raise NotImplementedError

    def exists(self, storage_key: str) -> bool:
        raise NotImplementedError


def get_storage_backend() -> StorageBackend:
    if settings.storage_backend == "local":
        return LocalEncryptedStorage(settings.vault_storage_path)
    if settings.storage_backend == "s3_ready":
        return S3ReadyStoragePlaceholder()
    raise ValueError(f"Unsupported STORAGE_BACKEND: {settings.storage_backend}")


storage_backend: StorageBackend = get_storage_backend()
