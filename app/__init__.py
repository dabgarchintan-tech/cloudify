"""Cloudify application factory."""

import os
from pathlib import Path
from secrets import token_hex

from dotenv import load_dotenv
from sqlalchemy.exc import SQLAlchemyError

from .security import Cloudify, configure_security

from .config import CONFIGS
from .extensions import db, migrate
from .routes import api, dashboard


def create_app(config=None):
    app = Cloudify(__name__, instance_relative_config=True)
    load_dotenv(Path(app.root_path).parent / ".env", interpolate=False)
    overrides = config or {}
    environment = overrides.get("APP_ENV", os.getenv("APP_ENV", "development"))
    if environment not in CONFIGS:
        raise ValueError("Unknown APP_ENV")

    app.config.from_object(CONFIGS[environment])
    app.config.update(APP_ENV=environment, SECRET_KEY=os.getenv("SECRET_KEY"))
    if environment != "testing" and os.getenv("DATABASE_URL"):
        app.config["SQLALCHEMY_DATABASE_URI"] = os.environ["DATABASE_URL"]
    app.config.update(overrides)

    if environment == "production":
        app.config["DEBUG"] = False
        app.config.update(TESTING=False, PROPAGATE_EXCEPTIONS=False)
        key = (app.config["SECRET_KEY"] or "").strip()
        if len(key) < 32 or len(set(key)) < 8:
            raise RuntimeError("Production requires a random SECRET_KEY of at least 32 characters")
    elif not app.config["SECRET_KEY"]:
        app.config["SECRET_KEY"] = token_hex(32)

    Path(app.instance_path).mkdir(parents=True, exist_ok=True)
    try:
        db.init_app(app)
    except (ValueError, ImportError, SQLAlchemyError):
        raise RuntimeError("Check DATABASE_URL and the database driver") from None
    migrate.init_app(app, db)
    app.register_blueprint(dashboard)
    app.register_blueprint(api)
    configure_security(app)
    return app
