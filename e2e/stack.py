# SPDX-License-Identifier: AGPL-3.0-only
"""Everything an NFS-e goes through, on this computer: a SoftHSM token
standing in for the card, a local mTLS server standing in for the RFB,
nfse-agent with scripted dialogs, cascalho-server on a fresh database, and
this web app built and served by vite preview.

    python3 e2e/stack.py STATE_FILE

writes {"web": URL, "email": ..., "password": ...} to STATE_FILE once all
is up, and stops everything on SIGTERM. Reuses nfse-agent's integration
helpers for the token and the certificates.
"""

import base64
import gzip
import http.server
import json
import os
import shutil
import signal
import socket
import ssl
import subprocess
import sys
import tempfile
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.dirname(HERE)
SRC = os.path.dirname(WEB)
AGENT_DIR = os.environ.get("NFSE_AGENT_DIR", os.path.join(SRC, "nfse-agent"))
SERVER_DIR = os.environ.get("CASCALHO_SERVER_DIR", os.path.join(SRC, "cascalho-server"))
sys.path.insert(0, os.path.join(AGENT_DIR, "tests", "integration"))
import test_agent as kit  # noqa: E402

VITE = os.path.join(WEB, "node_modules", ".bin", "vite")
AGENT = os.environ.get("AGENT_BIN", os.path.join(AGENT_DIR, "build", "nfse-agent-test"))
EMAIL = "e2e@example.com"
PASSWORD = "correct horse battery"
# The access key of the NFS-e the fake RFB issues (see the server's tests).
KEY = "31062002123456780001950000000000012261100000000170"


def nfse_for(signed_dps):
    """The NFS-e wrapping a signed DPS, as the RFB answers."""
    dps = signed_dps.split("?>", 1)[1] if signed_dps.startswith("<?xml") else signed_dps
    return ('<?xml version="1.0" encoding="utf-8"?><NFSe versao="1.01" xmlns="http://www.sped.fazenda.gov.br/nfse">'
            f'<infNFSe Id="NFS{KEY}"><nNFSe>12</nNFSe><cStat>100</cStat>{dps}</infNFSe></NFSe>')


def gz(text):
    return base64.b64encode(gzip.compress(text.encode())).decode()


class Rfb(http.server.BaseHTTPRequestHandler):
    """Sefin and ADN: issues every DPS it gets."""
    issued = {}  # DPS id -> NFS-e

    def log_message(self, *args):
        pass

    def _send(self, status, ctype, body):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        dps = gzip.decompress(base64.b64decode(json.loads(body)["dpsXmlGZipB64"])).decode()
        dps_id = dps.split('Id="', 1)[1].split('"', 1)[0]
        Rfb.issued[dps_id] = nfse_for(dps)
        self._send(201, "application/json",
                   json.dumps({"chaveAcesso": KEY, "nfseXmlGZipB64": gz(Rfb.issued[dps_id])}).encode())

    def do_GET(self):
        if self.path.startswith("/SefinNacional/dps/"):
            dps_id = self.path.rsplit("/", 1)[1]
            if dps_id in Rfb.issued:
                self._send(200, "application/json", json.dumps({"chaveAcesso": KEY}).encode())
            else:
                self._send(404, "application/json", b"{}")
        elif self.path == f"/SefinNacional/nfse/{KEY}":
            last = list(Rfb.issued.values())[-1]
            self._send(200, "application/json", json.dumps({"nfseXmlGZipB64": gz(last)}).encode())
        elif self.path == f"/danfse/{KEY}":
            self._send(200, "application/pdf", b"%PDF-1.4 e2e")
        # ADN's municipal parameters: Belo Horizonte has 001 and 003 under
        # 01.01.01 (made-up rates).
        elif self.path == "/parametrizacao/3106200/convenio":
            self._send(200, "application/json", json.dumps({
                "parametrosConvenio": {"aderenteAmbienteNacional": 1, "aderenteEmissorNacional": 1},
                "mensagem": "ok"}).encode())
        elif self.path.startswith("/parametrizacao/3106200/01.01.01.") and self.path.endswith("/aliquota") \
                and self.path.split("/")[3][-3:] in ("001", "003"):
            service = self.path.split("/")[3]
            rate = 5.0 if service.endswith("001") else 2.0
            self._send(200, "application/json", json.dumps({
                "aliquotas": {service: [{"Incidencia": "SIM", "Aliq": rate, "DtIni": "2023-01-02T00:00:00", "DtFim": None}]},
                "mensagem": "ok"}).encode())
        elif self.path.startswith("/parametrizacao/"):
            self._send(404, "application/json", json.dumps({"aliquotas": None, "mensagem": "none"}).encode())
        else:
            self._send(404, "text/plain", b"")


def wait_for(port, what, proc=None, seconds=60):
    deadline = time.time() + seconds
    while time.time() < deadline:
        if proc and proc.poll() is not None:
            raise SystemExit(f"{what} exited with {proc.returncode}")
        try:
            socket.create_connection(("127.0.0.1", port), timeout=0.2).close()
            return
        except OSError:
            time.sleep(0.1)
    raise SystemExit(f"{what} did not start on port {port}")


def main(state_file):
    d = tempfile.mkdtemp(prefix="cascalho-e2e-")
    procs = []

    def stop(*_):
        for p in reversed(procs):
            p.terminate()
        for p in procs:
            try:
                p.wait(timeout=10)
            except subprocess.TimeoutExpired:
                p.kill()
        shutil.rmtree(d, ignore_errors=True)
        sys.exit(0)

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)

    # The card and the RFB.
    kit.make_token(d)
    os.environ["SOFTHSM2_CONF"] = os.path.join(d, "softhsm2.conf")
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(os.path.join(d, "server.pem"), os.path.join(d, "server.key"))
    ctx.load_verify_locations(os.path.join(d, "ca.pem"))
    ctx.verify_mode = ssl.CERT_REQUIRED
    rfb = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Rfb)
    rfb.socket = ctx.wrap_socket(rfb.socket, server_side=True)
    threading.Thread(target=rfb.serve_forever, daemon=True).start()
    rfb_url = f"https://localhost:{rfb.server_address[1]}"

    web_port, agent_port, server_port = kit.free_port(), kit.free_port(), kit.free_port()
    origin = f"http://127.0.0.1:{web_port}"

    # The agent: dialogs answered yes, the CNPJ's certificate, the PIN.
    ui = os.path.join(d, "ui")
    with open(ui, "w") as f:
        f.write(f"confirm=yes;pick=default;pin={kit.PIN}")
    procs.append(subprocess.Popen(
        [AGENT, "--origin", origin, "--port", str(agent_port), "--module", kit.softhsm_module(),
         "--data-dir", os.path.join(d, "agent"), "--language", "en-US",
         "--sefin-url", f"{rfb_url}/SefinNacional", "--adn-url", rfb_url,
         "--ca-bundle", os.path.join(d, "ca.pem"), "--recovery-delays-ms", "[10]"],
        env=dict(os.environ, NFSE_AGENT_FAKE_UI_FILE=ui, NFSE_AGENT_FAKE_UI_LOG=os.path.join(d, "dialogs.log"))))
    wait_for(agent_port, "nfse-agent", procs[-1])

    # The server, on a database of its own, with one user.
    env = {k: v for k, v in os.environ.items() if not k.startswith(("BUNDLE_", "RUBYOPT", "GEM_"))}
    env.update(HANAMI_ENV="test", DATABASE_URL=f"sqlite://{d}/cascalho.sqlite",
               INVOICE_CLI=os.path.join(SERVER_DIR, "test", "fixtures", "fake-invoice"))
    subprocess.run(["bundle", "exec", "hanami", "db", "migrate"], cwd=SERVER_DIR, env=env, check=True,
                   capture_output=True)
    subprocess.run(["bin/cascalho", "user", "create", EMAIL], cwd=SERVER_DIR, env=env, check=True,
                   input=PASSWORD + "\n", text=True, capture_output=True)
    procs.append(subprocess.Popen(["bundle", "exec", "puma", "-b", f"tcp://127.0.0.1:{server_port}", "config.ru"],
                                  cwd=SERVER_DIR, env=env, stdout=subprocess.DEVNULL))
    wait_for(server_port, "cascalho-server", procs[-1])

    # The web app, talking to that agent and proxying /api to that server.
    web_env = dict(os.environ, VITE_AGENT_URL=f"http://127.0.0.1:{agent_port}",
                   CASCALHO_API=f"http://127.0.0.1:{server_port}")
    subprocess.run([VITE, "build", "--outDir", os.path.join(d, "dist")], cwd=WEB, env=web_env,
                   check=True, capture_output=True)
    procs.append(subprocess.Popen([VITE, "preview", "--outDir", os.path.join(d, "dist"),
                                   "--port", str(web_port), "--strictPort", "--host", "127.0.0.1"],
                                  cwd=WEB, env=web_env, stdout=subprocess.DEVNULL))
    wait_for(web_port, "vite preview", procs[-1])

    with open(state_file, "w") as f:
        json.dump({"web": origin, "email": EMAIL, "password": PASSWORD,
                   "dialogs": os.path.join(d, "dialogs.log")}, f)
    signal.pause()


if __name__ == "__main__":
    main(sys.argv[1])
