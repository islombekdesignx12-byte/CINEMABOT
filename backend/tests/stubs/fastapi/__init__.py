"""Offline stand-in for FastAPI used ONLY when the real package is not installed (see conftest.py).
It lets route handler functions be imported and awaited directly; it does not do routing/validation."""
class HTTPException(Exception):
    def __init__(self, status_code: int, detail=None, headers=None):
        super().__init__(str(detail)); self.status_code = status_code; self.detail = detail
class _Marker:
    def __init__(self, *a, **k): self.default = a[0] if a else k.get("default")
def Depends(fn=None): return fn
def Query(default=None, **k): return default
def Form(default=None, **k): return default
def File(default=None, **k): return default
class UploadFile: ...
class Request:
    def __init__(self, headers=None, client=None, url=None):
        self.headers = {k.lower(): v for k, v in (headers or {}).items()}
        self.client = client; self.url = url
class APIRouter:
    def __init__(self, prefix="", **k): self.prefix = prefix
    def _deco(self, *a, **k):
        return lambda fn: fn
    get = post = delete = put = _deco
class FastAPI: ...
