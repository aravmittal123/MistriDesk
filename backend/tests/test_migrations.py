import os
import subprocess
import sys
from pathlib import Path


def test_fresh_migration_and_schema_match(tmp_path):
    env = {
        **os.environ,
        "DATABASE_URL": "sqlite+aiosqlite:///" + (tmp_path / "migration.db").as_posix(),
    }
    root = Path(__file__).resolve().parents[1]
    for arguments in [("upgrade", "head"), ("check",)]:
        result = subprocess.run(
            [sys.executable, "-m", "alembic", *arguments],
            cwd=root,
            env=env,
            text=True,
            capture_output=True,
            timeout=60,
        )
        assert result.returncode == 0, result.stdout + result.stderr
