# SECRET VAULT — Private Digital Locker & Diary

A full-stack, security-first personal digital vault and date-based digital diary built with **React**, **Tailwind CSS**, **Framer Motion**, **Lucide Icons**, **FastAPI**, and **MongoDB**.

---

## Core Capabilities

- **Master Lock Authentication & First-Launch Setup**
  - Create your own secret PIN/password on first launch (never hardcoded in frontend code).
  - Password/PIN hashing with `scrypt` + per-secret 32-byte random salt & constant-time verification.
  - Brute-force protection with temporary lockout after repeated failed attempts.
  - 24-character Recovery Key generation, rotation, and vault recovery flow.
  - Server-side opaque session tokens (SHA-256 hashed in MongoDB) with automatic inactivity timeout and optional auto-lock on tab switch.
- **AES-256-GCM Encrypted Private File Storage**
  - Files are encrypted in 1 MB chunks using AES-256-GCM before resting on disk (`backend/vault_storage/`).
  - Zero public static file URLs — every preview, download, and HTTP `Range` video/audio stream is authenticated server-side.
  - Modular `StorageBackend` interface (`LocalEncryptedStorage` included, `S3ReadyStoragePlaceholder` ready for cloud object storage).
- **Date-Based Digital Diary & Calendar**
  - Automatically records upload date, upload time, file size, format, and category.
  - Manually assign or edit any file's diary date (`YYYY-MM-DD`).
  - Interactive monthly calendar & chronological timeline showing files and private notes per date.
- **Categories, Search, & Lifecycle Management**
  - 10 default folders: *Personal Documents, Education, Certificates, Projects, Memories, Photos, Videos, Financial Documents, Important Files, Others* + custom folders and file moving.
  - Search by file name, date, category, description, personal notes, tags, or format, plus date presets (*Today, Yesterday, Last 7 Days, Last 30 Days, Custom Range*).
  - Favorites, pinned files, recently opened tracking, Trash with restore & permanent delete, JSON metadata export, and full `.zip` backup & restore.

---

## Prerequisites

- **Python 3.10+** (tested on Python 3.13)
- **Node.js 18+** & **npm**
- **MongoDB Community Server** running locally on `mongodb://localhost:27017` (or a MongoDB Atlas URI)

---

## Quick Start (Localhost)

### 1. Configure Environment Variables

Copy the example environment file in `backend/` and customize `VAULT_SECRET_KEY` and `MONGODB_URI` if needed:

```bash
cd backend
copy .env.example .env   # On macOS/Linux: cp .env.example .env
```

Default `backend/.env` values:
```env
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB_NAME=secret_vault
STORAGE_BACKEND=local
VAULT_STORAGE_PATH=./vault_storage
VAULT_SECRET_KEY=replace-with-a-strong-64-char-random-secret-key
SESSION_TIMEOUT_MINUTES=30
MAX_FILE_SIZE_MB=200
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

### 2. Start MongoDB

If MongoDB is not running as a background service, start it manually (on Windows with MongoDB 8.x):

```powershell
mkdir C:\mongodb-data -Force
"C:\Program Files\MongoDB\Server\8.3\bin\mongod.exe" --dbpath C:\mongodb-data --port 27017
```

### 3. Install & Run Backend (FastAPI)

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

The API will be available at `http://127.0.0.1:8000` (health check: `http://127.0.0.1:8000/api/health`).

### 4. Install & Run Frontend (React + Vite)

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. On first launch, you will be prompted to name your vault, create your secret PIN/password, and save your 24-character recovery key.

---

## Running Automated Tests

With MongoDB running (or set `MONGODB_DB_NAME=secret_vault_test`), run the backend integration tests from `backend/`:

```bash
cd backend
pytest -v
```
