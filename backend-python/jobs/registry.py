"""Maps each job model to the function that processes it.

A handler takes a job instance and returns a JSON-serialisable dict (stored as `result`).
Raise `JobNotImplemented` for work that is planned but not built yet, or any other
exception for a real failure (which is retried up to `max_attempts`).
"""
from collections.abc import Callable

_HANDLERS: dict[type, Callable] = {}


class JobNotImplemented(Exception):
    """The handler for this job type does not exist yet. Never retried."""


def register(model: type) -> Callable:
    def decorator(func: Callable) -> Callable:
        _HANDLERS[model] = func
        return func

    return decorator


def registered_models() -> list[type]:
    return list(_HANDLERS)


def get_handler(model: type) -> Callable:
    return _HANDLERS.get(model, _missing_handler)


def _missing_handler(job):
    raise JobNotImplemented(f"No handler registered for {type(job).__name__}")
