// SPDX-License-Identifier: AGPL-3.0-only
import LoginView from './views/LoginView.vue'
import InvoiceNewView from './views/InvoiceNewView.vue'
import StatementNewView from './views/StatementNewView.vue'
import PaymentsView from './views/PaymentsView.vue'
import IdentitiesView from './views/IdentitiesView.vue'
import PayersView from './views/PayersView.vue'
import { useSession } from './stores/session.js'

export const routes = [
  { path: '/login', name: 'login', component: LoginView, meta: { public: true } },
  { path: '/', redirect: { name: 'payments' } },
  { path: '/invoices/new', name: 'invoice-new', component: InvoiceNewView },
  { path: '/statements/new', name: 'statement-new', component: StatementNewView },
  { path: '/payments', name: 'payments', component: PaymentsView },
  { path: '/identities', name: 'identities', component: IdentitiesView },
  { path: '/payers', name: 'payers', component: PayersView },
  { path: '/:rest(.*)', redirect: { name: 'payments' } }
]

// Every screen but the login needs a session.
export function guard(router) {
  router.beforeEach(async (to) => {
    if (to.meta.public) return true
    const session = useSession()
    if (!session.checked) await session.check()
    return session.user ? true : { name: 'login', query: { redirect: to.fullPath } }
  })
}
