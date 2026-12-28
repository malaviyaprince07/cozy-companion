"""
Optional local stdlib JSON server so the HTML/CSS/JS frontend can run all pet logic
and AI/ML decisions straight from Python (zero pip dependencies, localhost only).
"""

from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Any

from .pet_sim import PetWorld

MEM_PATH = Path(__file__).resolve().parent.parent / "dist" / "assets" / "brain_memory.json"
WORLD = PetWorld(name="Buddy", species="dog", seed=7)
WORLD.brain.load_memory(MEM_PATH)


class Handler(BaseHTTPRequestHandler):
    def _send_json(self, payload: dict[str, Any], status: int = 200) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        return json.loads(self.rfile.read(length).decode("utf-8"))

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self) -> None:
        if self.path == "/state":
            self._send_json(WORLD.snapshot())
        elif self.path == "/explain":
            self._send_json(WORLD.brain.explain(WORLD.context_mode, WORLD.quiet_mode, True))
        else:
            self._send_json({"error": "not found"}, 404)

    def do_POST(self) -> None:
        body = self._read_json()
        if self.path == "/tick":
            WORLD.tick(float(body.get("dt", 1.0 / 30.0)))
            self._send_json(WORLD.snapshot())
        elif self.path == "/action":
            snap = WORLD.interact(str(body.get("action", "")))
            WORLD.brain.save_memory(MEM_PATH)
            self._send_json(snap)
        elif self.path == "/context":
            WORLD.set_context(str(body.get("mode", "idle")))
            self._send_json(WORLD.snapshot())
        elif self.path == "/reward":
            q = WORLD.brain.learn(float(body.get("reward", 0.0)))
            WORLD.brain.save_memory(MEM_PATH)
            self._send_json({"updated_q": q, "explain": WORLD.brain.explain(WORLD.context_mode)})
        else:
            self._send_json({"error": "not found"}, 404)

    def log_message(self, format: str, *args: Any) -> None:
        return  # stay quiet


def run(host: str = "127.0.0.1", port: int = 8765) -> None:
    server = HTTPServer((host, port), Handler)
    print(f"Cozy Companion Python AI/ML server running on http://{host}:{port}")
    server.serve_forever()


if __name__ == "__main__":
    run()
