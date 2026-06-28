"""
SQLAlchemy engine / session setup.
Works with MySQL (XAMPP) via PyMySQL. Falls back gracefully so the app
can still be imported (e.g. for tooling) even if the DB isn't reachable yet.
"""
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

from .config import settings

connect_args = {}
if settings.DATABASE_URL.startswith("mysql"):
    connect_args = {"connect_timeout": 5}

engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,
    connect_args=connect_args,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
