from auth import router as auth_router
from fastapi import FastAPI
from tickets import router as tickets_router

app = FastAPI()
app.include_router(tickets_router)
app.include_router(auth_router)
@app.get("/health")
def check_health():
    return {"status": "ok"}