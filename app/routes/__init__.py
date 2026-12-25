from flask import Blueprint, render_template

dashboard = Blueprint("dashboard", __name__)
api = Blueprint("api", __name__, url_prefix="/api")


@dashboard.get("/")
def home():
    return render_template("index.html")


@api.get("/health")
def health():
    return {"status": "ok"}
