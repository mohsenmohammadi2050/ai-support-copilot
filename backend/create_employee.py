from getpass import getpass

from auth import normalize_email, password_hasher
from database import get_engine
from models import EmployeeRow
from sqlalchemy import select
from sqlalchemy.orm import Session


def main() -> None:
    email = normalize_email(input("Employee email: "))
    if not email or "@" not in email or len(email) > 254:
        raise SystemExit("Enter a valid employee email.")

    password = getpass("Employee password: ")
    if not 10 <= len(password) <= 256:
        raise SystemExit("Choose a passphrase between 10 and 256 characters.")
    if getpass("Confirm password: ") != password:
        raise SystemExit("Passwords did not match.")

    with Session(get_engine()) as session, session.begin():
        if session.scalar(select(EmployeeRow.id).where(EmployeeRow.email == email)) is not None:
            raise SystemExit("An employee with that email already exists.")
        session.add(EmployeeRow(email=email, password_hash=password_hasher.hash(password)))

    print(f"Created employee {email}.")


if __name__ == "__main__":
    main()
