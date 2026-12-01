"""Client for lrserver.py: python lrc.py <command words...>  (several commands: separate with ' ; ')."""
import os
import socket
import sys
import time

PORT = int(os.environ.get("LRPORT", "47011"))


def send(line: str) -> str:
    s = socket.create_connection(("127.0.0.1", PORT), timeout=600)
    s.sendall((line + "\n").encode())
    out = b""
    while not out.endswith(b"\n"):
        chunk = s.recv(4096)
        if not chunk:
            break
        out += chunk
    s.close()
    return out.decode().strip()


if __name__ == "__main__":
    for cmd in " ".join(sys.argv[1:]).split(" ; "):
        if cmd.startswith("sleep "):
            time.sleep(float(cmd.split()[1]))
            continue
        print(cmd, "->", send(cmd))
