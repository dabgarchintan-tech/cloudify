"""Environment-specific defaults for the Flask application."""


class Config:
    DEBUG = False
    SQLALCHEMY_ENGINE_OPTIONS = {"hide_parameters": True}
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_DATABASE_URI = "sqlite:///cloudify.sqlite3"


class Development(Config):
    pass


class Testing(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"


class Production(Config):
    SESSION_COOKIE_SECURE = True
    SESSION_COOKIE_SAMESITE = "Lax"


CONFIGS = {"development": Development, "testing": Testing, "production": Production}
