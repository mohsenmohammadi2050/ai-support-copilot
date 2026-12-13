import datetime
import hashlib
import secrets
from typing import Annotated

from config import Settings
from database import get_session
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from models import EmployeeRow, EmployeeSessionRow
from pwdlib import PasswordHash
from schemas import EmployeePublic, LoginRequest
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

router = APIRouter(prefix="/api/v1/auth", tags=["employee authentication"])

COOKIE_NAME = "copilot_session"
SESSION_TTL = datetime.timedelta(minutes=30)
DatabaseSession = Annotated[Session, Depends(get_session)]

password_hasher = PasswordHash.recommended()

DUMMY_PASSWORD_HASH = password_hasher.hash(secrets.token_urlsafe(32))


def normalize_email(email: str) -> str:
    return email.strip().lower()


def hash_session_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def require_auth_origin(request: Request) -> None:
    if request.headers.get("origin") not in Settings().auth_allowed_origins:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Invalid origin"
        )


def delete_session(session: Session, token: str | None) -> None:
    if token:
        statement = delete(EmployeeSessionRow).where(
            EmployeeSessionRow.token_hash == hash_session_token(token)
        )
        session.execute(statement)


def require_employee(
    request: Request, response: Response, session: DatabaseSession
) -> EmployeeRow:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in required"
        )

    statement = (
        select(EmployeeRow)
        .join(EmployeeSessionRow, EmployeeRow.id == EmployeeSessionRow.employee_id)
        .where(
            EmployeeSessionRow.token_hash == hash_session_token(token),
            EmployeeSessionRow.expires_at > datetime.datetime.now(datetime.UTC),
        )
    )

    employee = session.scalar(statement)
    if employee is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in required"
        )

    response.headers["Cache-Control"] = "no-store"
    return employee


@router.post("/login", response_model=EmployeePublic, dependencies=[Depends(require_auth_origin)])
def login(payload: LoginRequest, request: Request, response: Response, session: DatabaseSession) -> EmployeePublic:
    password = payload.password.get_secret_value()
    
    invalid_credentials = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid email or password",
    )
    
    if not 1 <= len(password) <= 256:
        raise invalid_credentials
    
    with session.begin():
        statement = select(EmployeeRow).where(EmployeeRow.email == normalize_email(payload.email))
        employee = session.scalar(statement)
        stored_hash = employee.password_hash if employee is not None else DUMMY_PASSWORD_HASH
        if not password_hasher.verify(password, stored_hash) or employee is None:
            raise invalid_credentials
        
        delete_session(session, request.cookies.get(COOKIE_NAME))
        token = secrets.token_urlsafe(32)
        session.add(
            EmployeeSessionRow(
                token_hash=hash_session_token(token),
                employee_id=employee.id,
                expires_at=datetime.datetime.now(datetime.UTC) + SESSION_TTL
            )
        )
        
        public_employee = EmployeePublic.model_validate(employee)
        
        response.set_cookie(
            key=COOKIE_NAME,
            value=token,
            max_age=int(SESSION_TTL.total_seconds()),
            httponly=True,
            secure=Settings().auth_cookie_secure,
            samesite="strict",
            path="/"
        )
        
        response.headers["Cache-Control"] = "no-store"
        return public_employee
    
    
@router.get("/me", response_model=EmployeePublic)
def me(employee: Annotated[EmployeeRow, Depends(require_employee)]) -> EmployeePublic:
    return EmployeePublic.model_validate(employee)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_auth_origin)])
def logout(request: Request, session: DatabaseSession) -> Response:
    with session.begin():
        delete_session(session, request.cookies.get(COOKIE_NAME))
    
    response = Response(
        status_code=status.HTTP_204_NO_CONTENT,
        headers={"Cache-Control": "no-store"},
    )
    
    response.delete_cookie(
        key=COOKIE_NAME,
        path="/",
        httponly=True,
        secure=Settings().auth_cookie_secure,
        samesite="strict",
    )
    return response