class Response:
    def __init__(self, content=None, status_code=200, headers=None, media_type=None):
        self.content=content; self.status_code=status_code; self.headers=headers or {}
class StreamingResponse(Response):
    def __init__(self, body, status_code=200, headers=None, media_type=None):
        super().__init__(None, status_code, headers); self.body=body
class JSONResponse(Response): ...
