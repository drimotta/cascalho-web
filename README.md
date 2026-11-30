# cascalho-web

The Cascalho web app: invoices, NFS-e issued through
[nfse-agent](../nfse-agent) on the user's computer, payments, identities and
payers. Vue 3, Pinia, vue-router and vue-i18n; served as static files next
to [cascalho-server](../cascalho-server), which answers under `/api`.

## Development

    make install
    make dev            # http://localhost:5173, /api proxied to localhost:2300
                        # (CASCALHO_API=URL for another server)
    make test           # Vitest: libraries and every screen
    make e2e            # Playwright: an NFS-e from the form to a fake RFB
    make build          # dist/, which bin/deploy in cascalho-server ships

The end-to-end test (`e2e/stack.py`) brings up a SoftHSM token, a local mTLS
server standing in for the RFB, nfse-agent with scripted dialogs,
cascalho-server on a fresh SQLite database and this app built with
`VITE_AGENT_URL` pointing at that agent. It expects the sibling checkouts
`../nfse-agent` (built with `make integration`), `../cascalho-server`
(`bundle install`) and `../libnfse`.

## How issuing works

1. The NFS-e form is read from libnfse's DPS layout (`GET /api/dps_schema`),
   leaving out what libnfse generates and what the server fills in from the
   identity, the payer, the amount and the date.
2. **Preview** asks the server to build the DPS and shows what it says.
   Cancelling discards it.
3. **Sign and issue** hands the DPS to the agent, which asks for
   confirmation and the PIN, signs it with the card and sends it to the RFB.
   The page records whatever the agent answers on the server
   (`src/lib/issuing.js`): authorized with the NFS-e and the DANFSe,
   rejected with the RFB's reasons, or unknown.
4. An unknown outcome blocks the identity's next DPS until **Look it up**
   settles it. On every visit to the form the page also records what the
   agent's journal kept from an earlier, interrupted visit.

## Customizing

Components carry no styles: everything is in `src/styles/`, so a design can
replace those files. Strings live only in `src/locales/` (pt-BR, en-US,
es-LA); a unit test keeps the three catalogues in step.

## License

AGPL-3.0-only. See LICENSE.
