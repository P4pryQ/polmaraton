"""
Jednorazowe logowanie do Garmin Connect – uruchom u siebie na komputerze (NIE na GitHubie):

    pip install -r scripts/requirements-garmin.txt
    python scripts/garmin_login.py

Poda e-mail, hasło i (jeśli masz) kod MFA. Na końcu wypisze token – skopiuj go w całości jako sekret
repozytorium GARMIN_TOKENS (Settings → Secrets and variables → Actions). Hasło nigdzie nie jest zapisywane.
Token daje dostęp do konta Garmin – nie wysyłaj go nikomu i nie wklejaj nigdzie poza sekretem GitHuba.
"""
import getpass

from garminconnect import Garmin


def main() -> None:
    email = input("E-mail Garmin Connect: ").strip()
    password = getpass.getpass("Hasło (nie będzie widoczne): ")
    g = Garmin(email, password, prompt_mfa=lambda: input("Kod MFA z e-maila/aplikacji: ").strip())
    g.login()
    name = g.get_full_name() if hasattr(g, "get_full_name") else ""
    print(f"\nZalogowano{f' jako {name}' if name else ''} ✓")
    print("\nSkopiuj CAŁĄ linię poniżej jako sekret GARMIN_TOKENS:\n")
    print(g.client.dumps())


if __name__ == "__main__":
    main()
