import logging
from logging.handlers import RotatingFileHandler
from pathlib import Path

security_logger = logging.getLogger("newsphere.security")


def configure_security_logging():
    log_dir = Path(__file__).resolve().parent.parent / "logs"
    log_dir.mkdir(parents=True, exist_ok=True)

    security_logger.setLevel(logging.INFO)
    security_logger.propagate = False

    if not security_logger.handlers:
        handler = RotatingFileHandler(
            log_dir / "security.log",
            maxBytes=5 * 1024 * 1024,
            backupCount=5,
            encoding="utf-8"
        )

        formatter = logging.Formatter(
            "%(asctime)s | %(levelname)s | %(message)s"
        )
        handler.setFormatter(formatter)
        security_logger.addHandler(handler)

    return security_logger
