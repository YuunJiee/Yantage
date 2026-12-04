import os
import sys
from pathlib import Path

from sqlalchemy import create_engine
from alembic import context

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from backend.models import Base

_backend_dir = Path(__file__).parent.parent
_data_dir = Path(os.environ.get("YANTAGE_DATA_DIR", str(_backend_dir)))
DATABASE_URL = f"sqlite:///{_data_dir / 'sql_app.db'}"

config = context.config
target_metadata = Base.metadata
# No fileConfig(): it disables every logger the app already created when
# migrations run at startup (main.py configures logging).


def run_migrations_offline() -> None:
    context.configure(
        url=DATABASE_URL,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
